from django.conf import settings
from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as PasswordError
from django.db import IntegrityError, connection, transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken, TokenError

from . import exam
from .languages import LANGUAGES, MAX_SIZE, parse
from .models import Viva

User = get_user_model()


class Credentials(serializers.Serializer):
    email = serializers.EmailField(max_length=150)
    password = serializers.CharField(trim_whitespace=False, max_length=256)
    name = serializers.CharField(max_length=80, required=False)


class Auth(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request, action):
        form = Credentials(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        email, password = data["email"].lower(), data["password"]
        if action == "signup":
            if not data.get("name"):
                raise ValidationError("Enter your name.")
            user = User(username=email, email=email, first_name=data["name"])
            try:
                validate_password(password, user)
            except PasswordError as exc:
                raise ValidationError(exc.messages)
            user.set_password(password)
            try:
                with transaction.atomic():
                    user.save()
            except IntegrityError:
                raise ValidationError("This email is already registered. Try signing in.")
        else:
            user = authenticate(username=email, password=password)
            if not user:
                raise ValidationError("Email or password is incorrect.")
        refresh = RefreshToken.for_user(user)
        return Response(dict(name=user.first_name, email=email, access=str(refresh.access_token), refresh=str(refresh)))


class Logout(APIView):
    def post(self, request):
        try:
            token = RefreshToken(request.data.get("refresh", ""))
            if str(token["user_id"]) == str(request.user.pk):
                token.blacklist()
        except (TokenError, KeyError, TypeError):
            pass
        return Response(status=204)


class Health(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = []

    def get(self, request):
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        return Response({"status": "ok"})


class Config(APIView):
    def get(self, request):
        return Response(dict(languages={k: v[1] for k, v in LANGUAGES.items()},
                             limit=MAX_SIZE, hosted=bool(settings.GROQ_API_KEY)))


def summary(v):
    return dict(id=v.id, filename=v.filename, language=v.language, created=v.created, updated=v.updated,
                practice_mode=v.practice_mode, score=v.score, answered=len(v.answers), total=len(v.questions))


def detail(v):
    current = v.questions[len(v.answers)] if v.score is None else None
    return dict(**summary(v), source=v.source, symbols=v.symbols, question=current, mode=v.generated_by,
                answers=v.answers, topics=exam.breakdown(v), stats=exam.assistance_stats(v),
                help_available=bool(settings.GROQ_API_KEY))


class Sessions(APIView):
    def get(self, request):
        history = Viva.objects.filter(owner=request.user).defer("source", "symbols")
        return Response([summary(v) for v in history])

    def post(self, request):
        if int(request.META.get("CONTENT_LENGTH") or 0) > MAX_SIZE + 8192:
            raise ValidationError("File too large. Choose up to 64 KB.")
        throttle = ScopedRateThrottle()
        self.throttle_scope = "upload"
        if not throttle.allow_request(request, self):
            self.throttled(request, throttle.wait())
        practice_mode = request.data.get("practice_mode", "interview")
        if practice_mode not in ("learning", "interview"):
            raise ValidationError("Select Learning or Interview mode.")
        upload = request.FILES.get("file")
        language, source, symbols = parse(upload)
        questions, mode = exam.questions(language, source, symbols)
        viva = Viva.objects.create(owner=request.user, filename=upload.name, language=language,
                                   source=source, symbols=symbols, questions=questions, generated_by=mode,
                                   practice_mode=practice_mode)
        return Response(detail(viva), status=201)


class SessionAction(serializers.Serializer):
    index = serializers.IntegerField(min_value=0)
    action = serializers.ChoiceField(choices=["answer", "hint", "reveal"], default="answer")
    answer = serializers.CharField(max_length=3000, required=False)
    hint_number = serializers.IntegerField(min_value=1, max_value=2, required=False)

    def validate(self, data):
        if data["action"] == "answer" and "answer" not in data:
            raise ValidationError("Enter an answer.")
        if data["action"] == "hint" and "hint_number" not in data:
            raise ValidationError("Select hint 1 or 2.")
        return data


class Session(APIView):
    def get(self, request, pk):
        return Response(detail(get_object_or_404(Viva, pk=pk, owner=request.user)))

    def post(self, request, pk):
        form = SessionAction(data=request.data)
        form.is_valid(raise_exception=True)
        viva = get_object_or_404(Viva, pk=pk, owner=request.user)
        if viva.score is not None or form.validated_data["index"] != len(viva.answers):
            return Response({"detail": "This question has already been answered. Refresh to continue."}, status=409)
        data = form.validated_data
        action = data["action"]
        if action != "answer" and viva.practice_mode != "learning":
            return Response({"detail": "Help is only available in Learning mode."}, status=403)
        # Keep model calls outside transactions. A stale request cannot overwrite newer work.
        try:
            if action == "hint":
                used = len(viva.questions[data["index"]].get("hints", []))
                if data["hint_number"] <= used:
                    return Response(detail(viva))
                if data["hint_number"] != used + 1:
                    raise ValidationError("Request the first hint before the second.")
                exam.give_hint(viva)
            elif action == "reveal":
                exam.reveal(viva)
            else:
                exam.grade(viva, data["answer"])
        except exam.AssistanceUnavailable:
            return Response({"detail": "AI help is unavailable for this question. Your score is unchanged. "
                                       "Try again or submit your own answer."}, status=503)
        now = timezone.now()
        changed = Viva.objects.filter(pk=pk, owner=request.user, updated=viva.updated).update(
            questions=viva.questions, answers=viva.answers, score=viva.score, updated=now)
        if not changed:
            return Response({"detail": "Session changed. Refresh to continue."}, status=409)
        viva.updated = now
        return Response(detail(viva))

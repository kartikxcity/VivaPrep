import uuid
from django.conf import settings
from django.db import models


class Viva(models.Model):
    MODES = [("interview", "Interview"), ("learning", "Learning")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    filename = models.CharField(max_length=160)
    language = models.CharField(max_length=32)
    practice_mode = models.CharField(max_length=12, choices=MODES, default="interview")
    source = models.TextField()
    symbols = models.JSONField()
    questions = models.JSONField()
    answers = models.JSONField(default=list)
    generated_by = models.CharField(max_length=10)
    score = models.PositiveSmallIntegerField(null=True)
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated"]

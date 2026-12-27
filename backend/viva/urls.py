from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from . import views

urlpatterns = [
    path("api/health/", views.Health.as_view()),
    path("api/signup/", views.Auth.as_view(), {"action": "signup"}),
    path("api/login/", views.Auth.as_view(), {"action": "login"}),
    path("api/logout/", views.Logout.as_view()),
    path("api/refresh/", TokenRefreshView.as_view()),
    path("api/config/", views.Config.as_view()),
    path("api/sessions/", views.Sessions.as_view()),
    path("api/sessions/<uuid:pk>/", views.Session.as_view()),
]

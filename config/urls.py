from django.contrib import admin
from django.conf import settings
from django.urls import path, re_path
from django.views.static import serve as static_serve

from racing import views

urlpatterns = [
    path("admin/", admin.site.urls),
    path("", views.home, name="home"),
    path("race/", views.race, name="race"),
    path("api/rooms/", views.api_rooms, name="api_rooms"),
    path("api/rooms/<str:code>/", views.api_room_detail, name="api_room_detail"),
    # browsers always request /favicon.ico at the site root
    re_path(
        r"^favicon\.ico$",
        static_serve,
        {"document_root": settings.STATICFILES_DIRS[0], "path": "favicon.ico"},
    ),
]

# daphne (ASGI) does not serve static files the way `manage.py runserver` does,
# so in DEBUG we serve them explicitly.
if settings.DEBUG:
    urlpatterns += [
        re_path(
            r"^static/(?P<path>.*)$",
            static_serve,
            {"document_root": settings.STATICFILES_DIRS[0]},
        ),
    ]

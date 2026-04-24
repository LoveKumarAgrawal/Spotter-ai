from django.urls import path
from . import views

urlpatterns = [
    path("health/",          views.health_check,    name="health-check"),
    path("trip/process/",    views.process_trip,    name="process-trip"),
    path("trip/geocode/",    views.geocode_location, name="geocode-location"),
]

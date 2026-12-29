from django.contrib import admin

from .models import Award, Education, Experience, Milestone, Testimonial

COMMON = ("display_order", "is_active")


@admin.register(Experience)
class ExperienceAdmin(admin.ModelAdmin):
    list_display = ("role", "organization", "start_date", "end_date", "is_current") + COMMON
    list_editable = COMMON


@admin.register(Education)
class EducationAdmin(admin.ModelAdmin):
    list_display = ("qualification", "institution", "start_date", "end_date") + COMMON
    list_editable = COMMON


@admin.register(Milestone)
class MilestoneAdmin(admin.ModelAdmin):
    list_display = ("title", "source", "start_date") + COMMON
    list_editable = COMMON


@admin.register(Award)
class AwardAdmin(admin.ModelAdmin):
    list_display = ("title", "issuer", "year") + COMMON
    list_editable = COMMON


@admin.register(Testimonial)
class TestimonialAdmin(admin.ModelAdmin):
    list_display = ("author", "role", "is_approved") + COMMON
    list_editable = ("is_approved",) + COMMON

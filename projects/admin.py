from django.contrib import admin

from .models import Project, ProjectImage


class ProjectImageInline(admin.TabularInline):
    model = ProjectImage
    extra = 1


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ("title", "category", "year", "featured", "is_active", "display_order")
    list_editable = ("featured", "is_active", "display_order")
    list_filter = ("category", "featured", "is_active")
    search_fields = ("title", "summary", "technologies")
    prepopulated_fields = {"slug": ("title",)}
    inlines = [ProjectImageInline]

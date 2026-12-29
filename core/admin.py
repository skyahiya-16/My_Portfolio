from django.contrib import admin

from .models import Profile, SocialLink


@admin.register(Profile)
class ProfileAdmin(admin.ModelAdmin):
    list_display = ("full_name", "display_name", "profession", "updated_at")
    fieldsets = (
        ("Identity", {"fields": ("full_name", "display_name", "profession", "headline", "location", "availability")}),
        ("About", {"fields": ("introduction", "biography", "interests", "technical_journey", "positioning")}),
        ("Media", {"fields": ("portrait", "portrait_alt", "resume", "favicon")}),
        ("Public contact & SEO", {"fields": ("public_email", "website_url", "seo_description")}),
    )

    def has_add_permission(self, request):
        return not Profile.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(SocialLink)
class SocialLinkAdmin(admin.ModelAdmin):
    list_display = ("name", "url", "display_order", "is_active")
    list_editable = ("display_order", "is_active")

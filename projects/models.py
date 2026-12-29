import re

from django.db import models
from django.utils.text import slugify

YOUTUBE_RE = re.compile(r"(?:youtube\.com/(?:watch\?v=|embed/|shorts/)|youtu\.be/)([A-Za-z0-9_-]{11})")


class Project(models.Model):
    title = models.CharField(max_length=160)
    slug = models.SlugField(max_length=180, unique=True, blank=True)
    category = models.CharField(max_length=60, blank=True, help_text="e.g. Web App, API, Tool")
    year = models.PositiveIntegerField(null=True, blank=True)
    summary = models.CharField(max_length=240)
    description = models.TextField(blank=True)
    role = models.CharField(max_length=160, blank=True)
    technologies = models.CharField(max_length=300, blank=True, help_text="Comma-separated, e.g. Django, PostgreSQL")
    cover_image = models.ImageField(upload_to="projects/covers/", blank=True)
    featured = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    live_url = models.URLField(blank=True)
    source_url = models.URLField(blank=True)
    video_url = models.URLField(blank=True, help_text="YouTube URL (optional).")
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-featured", "display_order", "-created_at"]

    def __str__(self):
        return self.title

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.title) or "project"
            slug, n = base, 2
            while Project.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug, n = f"{base}-{n}", n + 1
            self.slug = slug
        super().save(*args, **kwargs)

    @property
    def tech_list(self):
        return [t.strip() for t in self.technologies.split(",") if t.strip()]

    @property
    def youtube_id(self):
        m = YOUTUBE_RE.search(self.video_url or "")
        return m.group(1) if m else ""

    def as_dict(self, request=None):
        return {
            "slug": self.slug,
            "title": self.title,
            "category": self.category,
            "year": self.year,
            "summary": self.summary,
            "description": self.description,
            "role": self.role,
            "tech": self.tech_list,
            "cover": self.cover_image.url if self.cover_image else "",
            "gallery": [{"src": g.image.url, "alt": g.alt_text or self.title} for g in self.gallery.all()],
            "video": self.youtube_id,
            "live": self.live_url,
            "source": self.source_url,
        }


class ProjectImage(models.Model):
    project = models.ForeignKey(Project, related_name="gallery", on_delete=models.CASCADE)
    image = models.ImageField(upload_to="projects/gallery/")
    alt_text = models.CharField(max_length=200, blank=True)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["display_order", "id"]

    def __str__(self):
        return f"{self.project.title} image {self.pk}"

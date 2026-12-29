import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.urls import reverse

from core.models import Profile, SocialLink
from experience.models import Award, Experience
from projects.models import Project


class HomeTests(TestCase):
    def test_home_renders_without_any_data(self):
        r = self.client.get(reverse("core:home"))
        self.assertEqual(r.status_code, 200)
        self.assertContains(r, "Projects are on the way.")
        self.assertNotContains(r, 'id="skills"')
        self.assertNotContains(r, 'id="experience"')
        self.assertNotContains(r, 'id="recognition"')
        self.assertContains(r, "<h1", count=1)

    def test_seed_and_optional_sections(self):
        call_command("seed_profile", verbosity=0)
        r = self.client.get(reverse("core:home"))
        self.assertContains(r, "YAHIYA")
        self.assertContains(r, "Python Full-Stack Developer")
        self.assertContains(r, 'id="skills"')
        self.assertContains(r, "B.Sc. Information Technology")
        self.assertNotContains(r, "mailto:")            # no email invented
        self.assertNotContains(r, "Resume</a>")           # no resume until uploaded
        self.assertNotContains(r, 'id="recognition"')
        call_command("seed_profile", verbosity=0)         # idempotent
        self.assertEqual(Profile.objects.count(), 1)

    def test_conditional_content_appears_only_when_real(self):
        Profile.objects.create(full_name="T", display_name="T", profession="Dev", public_email="a@b.co", location="Mumbai, India")
        SocialLink.objects.create(platform="github", url="https://github.com/example")
        Award.objects.create(title="Real award")
        Experience.objects.create(organization="Org", role="Role")
        r = self.client.get(reverse("core:home"))
        self.assertContains(r, "mailto:a@b.co")
        self.assertContains(r, "https://github.com/example")
        self.assertContains(r, "Real award")
        self.assertContains(r, 'id="experience"')

    def test_inactive_project_hidden_and_filter_data(self):
        Project.objects.create(title="One", summary="s", category="Web", technologies="Django, PostgreSQL")
        Project.objects.create(title="Hidden", summary="s", is_active=False)
        r = self.client.get(reverse("core:home"))
        self.assertContains(r, 'data-slug="one"')
        self.assertNotContains(r, 'data-slug="hidden"')
        self.assertEqual(Project.objects.get(title="One").tech_list, ["Django", "PostgreSQL"])

    def test_youtube_id_parsing(self):
        p = Project(title="v", summary="s", video_url="https://youtu.be/dQw4w9WgXcQ")
        self.assertEqual(p.youtube_id, "dQw4w9WgXcQ")
        self.assertEqual(Project(title="x", summary="s", video_url="https://example.com").youtube_id, "")


class ResumeTests(TestCase):
    def test_resume_404_when_missing(self):
        self.assertEqual(self.client.get(reverse("core:resume")).status_code, 404)

    def test_resume_download(self):
        with tempfile.TemporaryDirectory() as tmp, override_settings(MEDIA_ROOT=tmp):
            p = Profile.objects.create(full_name="A B", display_name="AB", profession="Dev")
            p.resume.save("cv.pdf", SimpleUploadedFile("cv.pdf", b"%PDF-1.4 test"))
            r = self.client.get(reverse("core:resume"))
            self.assertEqual(r.status_code, 200)
            self.assertIn("attachment", r["Content-Disposition"])
            b"".join(r.streaming_content)
            self.assertContains(self.client.get(reverse("core:home")), "Resume</a>")


class GlassLayoutTests(TestCase):
    def test_hero_name_split_stats_and_github(self):
        Profile.objects.create(full_name="Shaikh Yahiya", display_name="YAHIYA", profession="Python Full-Stack Developer", location="Mumbai, India")
        SocialLink.objects.create(platform="github", url="https://github.com/example")
        Project.objects.create(title="P1", summary="s")
        r = self.client.get(reverse("core:home"))
        self.assertContains(r, '<span class="accent">Yahiya</span>')
        self.assertContains(r, '<span class="accent">Python</span> Full-Stack Developer')
        self.assertContains(r, 'class="btn btn--glass" href="https://github.com/example"')
        self.assertContains(r, "code-card")
        self.assertEqual([s["label"] for s in r.context["stats"]], ["Projects"])  # only real counts; zero values hidden
        self.assertNotContains(r, "95%")

    def test_no_profile_no_code_card(self):
        self.assertNotContains(self.client.get(reverse("core:home")), "code-card glass")

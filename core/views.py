import json

from django.http import FileResponse, Http404
from django.shortcuts import render
from django.urls import reverse

from contact.forms import ContactForm
from experience.models import Award, Education, Experience, Milestone, Testimonial
from projects.models import Project
from skills.models import Skill

from .models import Profile, SocialLink


def _jsonld(profile, socials, request):
    if not profile:
        return ""
    data = {"@context": "https://schema.org", "@type": "Person", "name": profile.full_name, "jobTitle": profile.profession}
    if profile.website_url:
        data["url"] = profile.website_url
    if profile.public_email:
        data["email"] = profile.public_email
    if profile.location:
        data["address"] = {"@type": "PostalAddress", "addressLocality": profile.location}
    if socials:
        data["sameAs"] = [s.url for s in socials]
    return json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")


def home(request):
    profile = Profile.load()
    socials = list(SocialLink.objects.filter(is_active=True))
    projects = list(Project.objects.filter(is_active=True).prefetch_related("gallery"))
    skills = Skill.objects.filter(is_active=True)
    skill_groups = []
    for key, label in Skill.CATEGORIES:
        items = [s for s in skills if s.category == key]
        if items:
            skill_groups.append({"key": key, "label": label, "items": items})

    work, education, milestones = (
        list(Experience.objects.filter(is_active=True)),
        list(Education.objects.filter(is_active=True)),
        list(Milestone.objects.filter(is_active=True)),
    )
    awards = list(Award.objects.filter(is_active=True))
    testimonials = list(Testimonial.objects.filter(is_active=True, is_approved=True))

    categories = sorted({p.category for p in projects if p.category})
    top_skills = [s.name for s in skills[:6]]

    name_parts = (profile.full_name.split() if profile else [])
    role_parts = (profile.profession.split(" ", 1) if profile else [])
    github = next((x for x in socials if x.platform == "github"), None)
    stats = [
        {"key": "projects", "label": "Projects", "value": len(projects)},
        {"key": "skills", "label": "Technologies", "value": len(list(skills))},
        {"key": "work", "label": "Work roles", "value": len(work)},
        {"key": "learning", "label": "Learning milestones", "value": len(milestones)},
    ]
    stats = [x for x in stats if x["value"] > 0][:4]  # real counts only; hidden when zero

    ctx = {
        "profile": profile,
        "name_first": " ".join(name_parts[:-1]) if len(name_parts) > 1 else "",
        "name_last": name_parts[-1] if name_parts else "",
        "role_first": role_parts[0] if role_parts else "",
        "role_rest": role_parts[1] if len(role_parts) > 1 else "",
        "github": github,
        "stats": stats,
        "socials": socials,
        "projects": projects,
        "projects_json": [p.as_dict(request) for p in projects],
        "categories": categories,
        "skill_groups": skill_groups,
        "top_skills": top_skills,
        "work": work,
        "education": education,
        "milestones": milestones,
        "awards": awards,
        "testimonials": testimonials,
        "has_experience": bool(work or education or milestones),
        "has_about": bool(profile and (profile.introduction or profile.biography or education)),
        "form": ContactForm(),
        "jsonld": _jsonld(profile, socials, request),
        "canonical": profile.website_url if profile and profile.website_url else "",
        "contact_url": reverse("contact:submit"),
    }
    return render(request, "home.html", ctx)


def resume(request):
    profile = Profile.load()
    if not profile or not profile.resume:
        raise Http404("No resume has been uploaded.")
    try:
        handle = profile.resume.open("rb")
    except (FileNotFoundError, OSError):
        raise Http404("Resume file is missing.")
    return FileResponse(handle, as_attachment=True, filename=f"{profile.full_name.replace(' ', '_')}_Resume.pdf")

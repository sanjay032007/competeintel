"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  ArrowRight,
  Menu,
  X,
  ExternalLink,
  Check,
} from "lucide-react";
import "./interactup.css";

const InteractUpHeroParticles = dynamic(
  () => import("./hero-particles").then((m) => m.InteractUpHeroParticles),
  { ssr: false }
);

const CampusNetwork3D = dynamic(
  () => import("./campus-network-3d").then((m) => m.CampusNetwork3D),
  { ssr: false }
);

interface HeroSlide {
  index: string;
  eyebrow: string;
  title: string;
  description: string;
  image: string;
  tag: string;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    index: "01",
    eyebrow: "GLOBAL YOUTH & LEADERSHIP COMMUNITY",
    title: "Where Students Connect, Create & Lead.",
    description:
      "More than a community. A free platform for ambitious students to discover opportunities, build meaningful connections and turn their ideas into impact.",
    image: "/interactup/hero-students.jpg",
    tag: "COMMUNITY  ·  SPEAKING  ·  LEADERSHIP",
  },
  {
    index: "02",
    eyebrow: "PEER-LED SPEAKING & DEBATE",
    title: "Find Your Voice Beyond the Classroom.",
    description:
      "Practice impromptu speaking, debates, mock presses and storytelling inside supportive Connect Circles designed to overcome stage fear.",
    image: "/interactup/community-stage.jpg",
    tag: "CONNECT CIRCLES  ·  DEBATE  ·  CONFIDENCE",
  },
  {
    index: "03",
    eyebrow: "NATIONAL HACKATHONS & CHALLENGES",
    title: "Build Real Work With Real Teams.",
    description:
      "From case leagues and branding challenges to the InteractUp NEXUS National Hackathon, turn classroom theory into visible execution.",
    image: "/interactup/hero-students.jpg",
    tag: "NEXUS HACKATHON  ·  LIVE PROJECTS  ·  IMPACT",
  },
];

interface ProgramItem {
  num: string;
  title: string;
  description: string;
  image: string;
  details: string;
}

const PROGRAMS: ProgramItem[] = [
  {
    num: "01",
    title: "Connect Circles",
    description:
      "Free, peer-led progressive speaking sessions including JAM, debates, mock presses and storytelling rounds with constructive feedback on pacing and clarity.",
    image: "/interactup/community-stage.jpg",
    details:
      "Designed for students across disciplines who want a welcoming room to overcome stage fear and sharpen impromptu communication.",
  },
  {
    num: "02",
    title: "InteractUp International",
    description:
      "Global monthly youth conferences, policy debates and international delegations bringing diverse perspectives into structured dialogue.",
    image: "/interactup/hero-students.jpg",
    details:
      "Helps students build global awareness, policy reasoning and structured argumentation skills alongside peers from multiple regions.",
  },
  {
    num: "03",
    title: "InteractUp Social",
    description:
      "Grassroots social welfare drives and student-led community initiatives translating leadership principles into real-world service.",
    image: "/interactup/hero-students.jpg",
    details:
      "Bridges soft-skills growth with civic responsibility through hands-on teamwork and on-ground community outreach.",
  },
  {
    num: "04",
    title: "University Immersion & Chapters",
    description:
      "Official campus chapters and institutional immersion editions—such as the New Delhi Edition—bringing competitions and learning directly to colleges.",
    image: "/interactup/community-stage.jpg",
    details:
      "Equips student leaders on campus to host speaking rounds, run community drives and connect peers with national initiatives.",
  },
];

type OppCategory =
  | "All"
  | "Live Projects"
  | "Competitions"
  | "Workshops & Events"
  | "Leadership Opportunities";

interface OpportunityItem {
  title: string;
  category: Exclude<OppCategory, "All">;
  description: string;
  link: string;
  ctaLabel: string;
}

const OPPORTUNITIES: OpportunityItem[] = [
  {
    title: "InteractUp NEXUS National Hackathon",
    category: "Competitions",
    description:
      "Multi-round national challenge inviting student developers, designers and builders to reimagine digital experiences and community outreach.",
    link: "https://interactup.in/",
    ctaLabel: "Explore on InteractUp",
  },
  {
    title: "Live Industry Projects & Field Audits",
    category: "Live Projects",
    description:
      "Hands-on experiential challenges spanning market research, brand thinking and practical problem-solving for student teams.",
    link: "https://interactup.in/",
    ctaLabel: "Explore on InteractUp",
  },
  {
    title: "National Speaking & Case Leagues",
    category: "Competitions",
    description:
      "Structured online and institutional competitions spanning public speaking, policy debate, case studies and branding arenas.",
    link: "https://interactup.in/",
    ctaLabel: "Explore on InteractUp",
  },
  {
    title: "Connect Circles & Speaking Rounds",
    category: "Workshops & Events",
    description:
      "Regular peer-facilitated speaking rooms featuring JAM, storytelling, mock presses and constructive feedback sessions.",
    link: "https://interactup.in/",
    ctaLabel: "Join a Session",
  },
  {
    title: "International Youth Summits",
    category: "Workshops & Events",
    description:
      "Monthly youth conferences and policy forums fostering diplomatic thinking, public discourse and cross-campus collaboration.",
    link: "https://interactup.in/",
    ctaLabel: "View Summits",
  },
  {
    title: "Core Committee & Campus Chapter Leads",
    category: "Leadership Opportunities",
    description:
      "Student leadership tracks for organizing national initiatives, building campus chapters and leading community operations.",
    link: "https://interactup.in/",
    ctaLabel: "Learn How to Lead",
  },
];

const CATEGORIES: OppCategory[] = [
  "All",
  "Competitions",
  "Live Projects",
  "Workshops & Events",
  "Leadership Opportunities",
];

const COMMUNITY_ACTIVITIES = [
  {
    tag: "SPEAKING & DEBATE",
    title: "Weekly Connect Circles",
    description:
      "Students across disciplines gather to practice impromptu speaking, storytelling and structured debate in a supportive, judgment-free setting.",
    image: "/interactup/community-stage.jpg",
  },
  {
    tag: "EXPERIENTIAL LEARNING",
    title: "University Immersion Editions",
    description:
      "Campus-hosted programs—including institutional editions in New Delhi—bring workshops, competitions and peer collaboration together in person.",
    image: "/interactup/hero-students.jpg",
  },
  {
    tag: "INNOVATION",
    title: "InteractUp NEXUS Hackathon",
    description:
      "A national platform inviting designers, engineers and creative thinkers to experiment, collaborate and ship modern digital experiences.",
    image: "/interactup/hero-students.jpg",
  },
];

export function InteractUpExperience() {
  const [slideIdx, setSlideIdx] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<OppCategory>("All");
  const [selectedProgram, setSelectedProgram] = useState<ProgramItem | null>(
    null
  );
  const [collabOpen, setCollabOpen] = useState(false);
  const [collabSent, setCollabSent] = useState(false);
  const [heroFxReady, setHeroFxReady] = useState(false);
  const [networkMounted, setNetworkMounted] = useState(false);
  const progressRef = useRef<HTMLDivElement>(null);
  const networkAnchorRef = useRef<HTMLDivElement>(null);

  const slide = HERO_SLIDES[slideIdx];
  const filteredOpps =
    activeCategory === "All"
      ? OPPORTUNITIES
      : OPPORTUNITIES.filter((o) => o.category === activeCategory);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 32);
      if (progressRef.current) {
        const docH =
          document.documentElement.scrollHeight - window.innerHeight;
        const pct = docH > 0 ? Math.min(1, Math.max(0, y / docH)) : 0;
        progressRef.current.style.transform = `scaleX(${pct})`;
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>(".iu-reveal");
    if (!els.length) return;
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-visible");
            obs.unobserve(e.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, []);

  // Defer hero WebGL particles until after initial paint -> instant first frame
  useEffect(() => {
    const timer = window.setTimeout(() => setHeroFxReady(true), 220);
    return () => window.clearTimeout(timer);
  }, []);

  // Lazy-mount 3D Campus Network only when user scrolls near it
  useEffect(() => {
    const anchor = networkAnchorRef.current;
    if (!anchor) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setNetworkMounted(true);
          obs.disconnect();
        }
      },
      { rootMargin: "320px 0px" }
    );
    obs.observe(anchor);
    return () => obs.disconnect();
  }, []);

  const scrollTo = (id: string) => {
    setMobileOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="iu-page">
      {/* Hairline scroll progress */}
      <div
        ref={progressRef}
        aria-hidden="true"
        className="iu-progress"
        style={{ transform: "scaleX(0)" }}
      />

      {/* ==================== NAVBAR ==================== */}
      <header className={`iu-header ${scrolled ? "is-scrolled" : ""}`}>
        <div className="iu-container iu-header-inner">
          <button
            type="button"
            onClick={() => scrollTo("home")}
            className="iu-brand"
          >
            INTERACTUP
          </button>

          <nav className="iu-nav" aria-label="Primary navigation">
            <button type="button" onClick={() => scrollTo("home")}>
              Home
            </button>
            <button type="button" onClick={() => scrollTo("about")}>
              About
            </button>
            <button type="button" onClick={() => scrollTo("programs")}>
              Programs
            </button>
            <button type="button" onClick={() => scrollTo("opportunities")}>
              Opportunities
            </button>
            <button type="button" onClick={() => scrollTo("campus-network")}>
              Campus Network
            </button>
            <button type="button" onClick={() => scrollTo("partners")}>
              Partners
            </button>
          </nav>

          <div className="iu-header-right">
            <a
              href="https://interactup.in/"
              target="_blank"
              rel="noopener noreferrer"
              className="iu-btn-primary"
            >
              <span>Join InteractUp</span>
              <ArrowRight size={14} />
            </a>

            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileOpen(true)}
              className="iu-hamburger"
            >
              <Menu size={20} />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="iu-mobile-menu" role="dialog" aria-modal="true">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <span className="iu-brand">INTERACTUP</span>
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setMobileOpen(false)}
              className="iu-hamburger"
              style={{ display: "inline-flex" }}
            >
              <X size={20} />
            </button>
          </div>

          <div className="iu-mobile-nav">
            {[
              ["home", "Home"],
              ["about", "About"],
              ["programs", "Programs"],
              ["opportunities", "Opportunities"],
              ["campus-network", "Campus Network"],
              ["partners", "Partners"],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                className="iu-serif"
                onClick={() => scrollTo(id)}
              >
                {label}
              </button>
            ))}
          </div>

          <a
            href="https://interactup.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="iu-btn-primary"
            style={{ justifyContent: "center", padding: "16px 24px" }}
          >
            <span>Join InteractUp</span>
            <ArrowRight size={15} />
          </a>
        </div>
      )}

      {/* ==================== HERO ==================== */}
      <section id="home" className="iu-hero">
        <div className="iu-hero-media">
          <img
            src={slide.image}
            alt="Diverse Indian college students collaborating on campus"
            loading="eager"
            fetchPriority="high"
            decoding="async"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.opacity = "0";
            }}
          />
        </div>
        <div className="iu-hero-overlay" aria-hidden="true" />
        {heroFxReady && <InteractUpHeroParticles />}

        <div className="iu-container iu-hero-inner">
          <div>
            <p className="iu-eyebrow">{slide.eyebrow}</p>
            <h1 className="iu-serif iu-hero-title">{slide.title}</h1>
            <p className="iu-hero-desc">{slide.description}</p>

            <div className="iu-hero-actions">
              <button
                type="button"
                onClick={() => scrollTo("opportunities")}
                className="iu-btn-primary"
              >
                <span>Explore Opportunities</span>
                <ArrowRight size={15} />
              </button>
              <button
                type="button"
                onClick={() => scrollTo("about")}
                className="iu-btn-secondary"
              >
                <span>Discover InteractUp</span>
              </button>
            </div>
          </div>

          <div className="iu-hero-footer">
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="iu-slide-indicator">
                <span>{slide.index}</span>
                <span className="iu-slide-bar" />
                <span style={{ opacity: 0.55 }}>03</span>
              </div>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  letterSpacing: "0.24em",
                  color: "rgba(12,27,46,0.7)",
                }}
              >
                {slide.tag}
              </span>
            </div>

            <div className="iu-slide-arrows">
              <button
                type="button"
                aria-label="Previous slide"
                onClick={() =>
                  setSlideIdx(
                    (i) => (i - 1 + HERO_SLIDES.length) % HERO_SLIDES.length
                  )
                }
                className="iu-circle-btn"
              >
                <ArrowLeft size={16} />
              </button>
              <button
                type="button"
                aria-label="Next slide"
                onClick={() => setSlideIdx((i) => (i + 1) % HERO_SLIDES.length)}
                className="iu-circle-btn"
              >
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Sculpted organic curve transition */}
        <div className="iu-hero-curve" aria-hidden="true">
          <svg viewBox="0 0 1440 140" preserveAspectRatio="none">
            <path
              d="M0,104 C200,138 350,42 580,50 C810,58 980,96 1180,32 C1295,-4 1380,14 1440,52 L1440,140 L0,140 Z"
              fill="#F6F8FB"
            />
          </svg>
        </div>
      </section>

      {/* ==================== ABOUT ==================== */}
      <section id="about" className="iu-section">
        <div className="iu-container iu-about-grid iu-reveal">
          <div>
            <p className="iu-eyebrow">About InteractUp</p>
            <h2 className="iu-serif iu-h2">
              Bridging Academics and Real-World Execution.
            </h2>
            <p className="iu-body" style={{ marginTop: 22 }}>
              InteractUp is a free global public speaking, debate, leadership
              and youth professional development community built for students
              across disciplines, young professionals and aspiring founders.
            </p>
            <p className="iu-body" style={{ marginTop: 14 }}>
              Through supportive peer-led practice rooms, national competitions
              and community initiatives, students conquer stage fear and gain
              practical confidence that carries into careers and society.
            </p>

            <div className="iu-about-pillars">
              <div>
                <p className="iu-pillar-title">Mission</p>
                <p className="iu-body" style={{ marginTop: 8 }}>
                  Make public speaking, critical thinking and leadership
                  practice accessible and free for every student.
                </p>
              </div>
              <div>
                <p className="iu-pillar-title">Vision</p>
                <p className="iu-body" style={{ marginTop: 8 }}>
                  Nurture articulate, collaborative young leaders ready to
                  create meaningful impact on campus and beyond.
                </p>
              </div>
            </div>

            <div style={{ marginTop: 30 }}>
              <a
                href="https://interactup.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="iu-text-link"
              >
                <span>Discover Our Story</span>
                <ArrowRight size={14} />
              </a>
            </div>
          </div>

          <div className="iu-editorial-photo">
            <img
              src="/interactup/community-stage.jpg"
              alt="Indian college student speaker presenting to peers"
              loading="lazy"
              decoding="async"
            />
          </div>
        </div>
      </section>

      {/* ==================== PROGRAMS ==================== */}
      <section id="programs" className="iu-section-white">
        <div className="iu-container iu-reveal">
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "flex-end",
              gap: 20,
            }}
          >
            <div>
              <p className="iu-eyebrow">What We Run</p>
              <h2 className="iu-serif iu-h2">Programs &amp; Initiatives</h2>
            </div>
            <p className="iu-body" style={{ maxWidth: 380 }}>
              Structured experiences spanning speaking rooms, global youth
              summits, campus chapters and grassroots social welfare drives.
            </p>
          </div>

          <div className="iu-program-list">
            {PROGRAMS.map((prog) => (
              <div key={prog.num} className="iu-program-row">
                <span className="iu-program-num">{prog.num}</span>
                <div>
                  <h3 className="iu-serif iu-program-title">{prog.title}</h3>
                  <p className="iu-body" style={{ marginTop: 10, maxWidth: 560 }}>
                    {prog.description}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedProgram(prog)}
                    className="iu-text-link"
                    style={{ marginTop: 16 }}
                  >
                    <span>Learn More</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
                <img
                  src={prog.image}
                  alt={prog.title}
                  loading="lazy"
                  decoding="async"
                  className="iu-program-thumb"
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== OPPORTUNITIES ==================== */}
      <section id="opportunities" className="iu-section-band">
        <div className="iu-container iu-reveal">
          <p className="iu-eyebrow">Opportunity Discovery</p>
          <h2 className="iu-serif iu-h2">Ways to Participate</h2>
          <p className="iu-body" style={{ marginTop: 14, maxWidth: 520 }}>
            Explore categories of initiatives offered by InteractUp. Visit the
            official platform for currently open cohorts and application windows.
          </p>

          <div className="iu-filter-row" role="tablist" aria-label="Filter opportunities">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={activeCategory === cat}
                onClick={() => setActiveCategory(cat)}
                className={`iu-pill-btn ${activeCategory === cat ? "is-active" : ""}`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="iu-opp-grid">
            {filteredOpps.map((opp) => (
              <article key={opp.title} className="iu-opp-item">
                <div>
                  <span className="iu-opp-cat">{opp.category}</span>
                  <h3 className="iu-serif iu-opp-title">{opp.title}</h3>
                  <p className="iu-body" style={{ marginTop: 10 }}>
                    {opp.description}
                  </p>
                </div>
                <a
                  href={opp.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="iu-text-link"
                  style={{ width: "fit-content" }}
                >
                  <span>{opp.ctaLabel}</span>
                  <ExternalLink size={13} />
                </a>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== CAMPUS NETWORK (3D) ==================== */}
      <section id="campus-network" className="iu-section-white">
        <div className="iu-container iu-reveal">
          <p className="iu-eyebrow">Connected Ecosystem</p>
          <h2 className="iu-serif iu-h2">How the Campus Network Connects</h2>
          <p className="iu-body" style={{ marginTop: 14, maxWidth: 540 }}>
            Select any pillar below or move across the 3D network to see how
            students, chapters, speaking pods and organizations reinforce one
            another inside InteractUp.
          </p>

          <div ref={networkAnchorRef}>
            {networkMounted ? (
              <CampusNetwork3D />
            ) : (
              <div
                className="iu-network-shell"
                style={{
                  minHeight: 460,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 12,
                  letterSpacing: "0.22em",
                  textTransform: "uppercase",
                  color: "#4C6075",
                }}
              >
                Preparing interactive ecosystem...
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ==================== PARTNERS & COLLABORATION ==================== */}
      <section id="partners" className="iu-section">
        <div className="iu-container iu-reveal">
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "flex-end",
              gap: 20,
            }}
          >
            <div>
              <p className="iu-eyebrow">Collaboration</p>
              <h2 className="iu-serif iu-h2">Partner With InteractUp</h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setCollabSent(false);
                setCollabOpen(true);
              }}
              className="iu-btn-primary"
            >
              <span>Collaborate With Us</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <div className="iu-partners-grid">
            <div className="iu-collab-card">
              <h3 className="iu-serif iu-collab-title">
                Colleges &amp; Universities
              </h3>
              <p className="iu-body">
                Launch an official InteractUp campus chapter to bring free
                speaking rounds, skill workshops, competitions and institutional
                immersion editions to your students.
              </p>
            </div>
            <div className="iu-collab-card">
              <h3 className="iu-serif iu-collab-title">
                Companies &amp; Brands
              </h3>
              <p className="iu-body">
                Collaborate on live industry projects, youth engagement
                initiatives, market research audits and national innovation
                challenges.
              </p>
            </div>
            <div className="iu-collab-card">
              <h3 className="iu-serif iu-collab-title">
                Communities &amp; Youth Orgs
              </h3>
              <p className="iu-body">
                Co-host debates, global youth conferences and grassroots social
                welfare drives that widen opportunity across regions.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== COMMUNITY ACTIVITIES ==================== */}
      <section className="iu-section-white">
        <div className="iu-container iu-reveal">
          <p className="iu-eyebrow">Community in Action</p>
          <h2 className="iu-serif iu-h2">Moments That Build Leaders</h2>

          <div className="iu-stories-grid">
            {COMMUNITY_ACTIVITIES.map((item) => (
              <article key={item.title} className="iu-story-card">
                <img
                  src={item.image}
                  alt={item.title}
                  loading="lazy"
                  decoding="async"
                />
                <p
                  className="iu-eyebrow"
                  style={{ marginTop: 18, fontSize: 10 }}
                >
                  {item.tag}
                </p>
                <h3 className="iu-serif iu-story-title">{item.title}</h3>
                <p className="iu-body">{item.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== FINAL CTA ==================== */}
      <section className="iu-final-cta">
        <div className="iu-container iu-reveal">
          <p className="iu-eyebrow">Start Today · Free to Join</p>
          <h2 className="iu-serif iu-final-title">
            Your Next Chapter Starts Here.
          </h2>
          <p
            className="iu-body"
            style={{ maxWidth: 460, margin: "20px auto 0 auto" }}
          >
            Connect with a community that helps you discover your potential and
            create meaningful opportunities.
          </p>
          <div style={{ marginTop: 32 }}>
            <a
              href="https://interactup.in/"
              target="_blank"
              rel="noopener noreferrer"
              className="iu-btn-primary"
              style={{ padding: "15px 30px", fontSize: 13.5 }}
            >
              <span>Become a Part of InteractUp</span>
              <ArrowRight size={15} />
            </a>
          </div>
        </div>
      </section>

      {/* ==================== FOOTER ==================== */}
      <footer className="iu-footer">
        <div className="iu-container">
          <div className="iu-footer-grid">
            <div>
              <p
                style={{
                  margin: 0,
                  fontSize: 17,
                  fontWeight: 700,
                  letterSpacing: "0.24em",
                  color: "#FFFFFF",
                }}
              >
                INTERACTUP
              </p>
              <p
                style={{
                  marginTop: 14,
                  maxWidth: 340,
                  fontSize: 13.5,
                  color: "rgba(255,255,255,0.68)",
                }}
              >
                A free global public speaking, debate, leadership and youth
                development community bridging academics and real-world impact.
              </p>
            </div>

            <div>
              <p
                style={{
                  margin: "0 0 14px 0",
                  fontSize: 11,
                  fontWeight: 600,
                  letterSpacing: "0.22em",
                  textTransform: "uppercase",
                  color: "rgba(255,255,255,0.5)",
                }}
              >
                Explore
              </p>
              <div className="iu-footer-links">
                <button type="button" onClick={() => scrollTo("about")}>
                  About
                </button>
                <button type="button" onClick={() => scrollTo("programs")}>
                  Programs
                </button>
                <button type="button" onClick={() => scrollTo("opportunities")}>
                  Opportunities
                </button>
                <button
                  type="button"
                  onClick={() => scrollTo("campus-network")}
                >
                  Campus Network
                </button>
              </div>
            </div>

            <div>
              <p
                style={{
                  margin: "0 0 14px 0",
                  fontSize: 11,
                  fontWeight: 600,
                  letterSpacing: "0.22em",
                  textTransform: "uppercase",
                  color: "rgba(255,255,255,0.5)",
                }}
              >
                Connect
              </p>
              <div className="iu-footer-links">
                <a
                  href="https://interactup.in/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Official Website (interactup.in)
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setCollabSent(false);
                    setCollabOpen(true);
                  }}
                >
                  Collaboration Inquiry
                </button>
              </div>
            </div>
          </div>

          <div className="iu-footer-bottom">
            <span>© {new Date().getFullYear()} InteractUp. All rights reserved.</span>
            <span>Designed for InteractUp NEXUS National Hackathon</span>
          </div>
        </div>
      </footer>

      {/* Program Details Modal */}
      {selectedProgram && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 95,
            backgroundColor: "rgba(12,27,46,0.45)",
            backdropFilter: "blur(8px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 520,
              borderRadius: 20,
              backgroundColor: "#FFFFFF",
              padding: 32,
              boxShadow: "0 30px 70px -20px rgba(12,27,46,0.35)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span className="iu-eyebrow">Program {selectedProgram.num}</span>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setSelectedProgram(null)}
              >
                <X size={18} />
              </button>
            </div>
            <h3
              className="iu-serif"
              style={{ marginTop: 14, fontSize: 34, color: "#0C1B2E" }}
            >
              {selectedProgram.title}
            </h3>
            <p className="iu-body" style={{ marginTop: 14 }}>
              {selectedProgram.description}
            </p>
            <p className="iu-body" style={{ marginTop: 12 }}>
              {selectedProgram.details}
            </p>
            <div style={{ marginTop: 26, display: "flex", gap: 12 }}>
              <a
                href="https://interactup.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="iu-btn-primary"
              >
                <span>Visit interactup.in</span>
                <ExternalLink size={14} />
              </a>
              <button
                type="button"
                onClick={() => setSelectedProgram(null)}
                className="iu-btn-secondary"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collaboration Drawer */}
      {collabOpen && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 95,
            backgroundColor: "rgba(12,27,46,0.45)",
            backdropFilter: "blur(8px)",
            display: "flex",
            justifyContent: "flex-end",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 440,
              height: "100%",
              backgroundColor: "#FFFFFF",
              padding: 36,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span className="iu-eyebrow">Partnerships</span>
                <button
                  type="button"
                  aria-label="Close collaboration drawer"
                  onClick={() => setCollabOpen(false)}
                >
                  <X size={18} />
                </button>
              </div>
              <h3
                className="iu-serif"
                style={{ marginTop: 18, fontSize: 36, color: "#0C1B2E" }}
              >
                Collaborate With InteractUp
              </h3>
              <p className="iu-body" style={{ marginTop: 10 }}>
                To launch a campus chapter, co-host a summit or run a live
                student challenge, reach out directly through the official
                InteractUp portal.
              </p>
              {collabSent && (
                <div
                  style={{
                    marginTop: 24,
                    padding: 20,
                    borderRadius: 14,
                    backgroundColor: "#EDF3F9",
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <Check size={18} color="#1B5688" />
                  <span style={{ fontSize: 13.5, color: "#0C1B2E" }}>
                    Redirecting you to the official InteractUp platform.
                  </span>
                </div>
              )}
            </div>

            <a
              href="https://interactup.in/"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setCollabSent(true)}
              className="iu-btn-primary"
              style={{ justifyContent: "center", padding: "15px 24px" }}
            >
              <span>Connect via interactup.in</span>
              <ExternalLink size={15} />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

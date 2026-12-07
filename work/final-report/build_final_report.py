# -*- coding: utf-8 -*-
"""Build the CSC4130 Team 1 final report as ACM-style DOCX and PDF."""

from __future__ import annotations

import os
import re
import subprocess
from pathlib import Path

import acm_style as S
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parents[1]
FIG = ROOT / "figures"
OUT = REPO / "outputs"
OUT.mkdir(parents=True, exist_ok=True)

TITLE = "Momo: From a Low-Effort Desktop Companion to a Shared Virtual World"
SUBTITLE = (
    "CSC 4130 Introduction to Human-Computer Interaction, Final Report, "
    "Team 1 (Undergraduate), Fall 2026"
)
AUTHORS = [
    "XIHUA YANG (124090797), YIHAN ZHANG (124090894), YINGYING GUO (123090142)",
    "YUNZE SHI (124090567), ZEXUAN LIU (124090402)",
]

TEAM_ROWS = [
    ("1", "Xihua Yang", "124090797"),
    ("2", "Yihan Zhang", "124090894"),
    ("3", "Yingying Guo", "123090142"),
    ("4", "Yunze Shi", "124090567"),
    ("5", "Zexuan Liu", "124090402"),
]


def _add_page_field(paragraph):
    run = paragraph.add_run()
    S._set_run_fonts(run, S.SERIF, 8.5)
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    run._r.append(begin)

    instr_run = paragraph.add_run()
    S._set_run_fonts(instr_run, S.SERIF, 8.5)
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = r" PAGE \* MERGEFORMAT "
    instr_run._r.append(instr)

    sep_run = paragraph.add_run()
    S._set_run_fonts(sep_run, S.SERIF, 8.5)
    sep = OxmlElement("w:fldChar")
    sep.set(qn("w:fldCharType"), "separate")
    sep_run._r.append(sep)

    value_run = paragraph.add_run("1")
    S._set_run_fonts(value_run, S.SERIF, 8.5)

    end_run = paragraph.add_run()
    S._set_run_fonts(end_run, S.SERIF, 8.5)
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    end_run._r.append(end)


def _remove_table_borders(table):
    tblPr = table._tbl.tblPr
    existing = tblPr.find(qn("w:tblBorders"))
    if existing is not None:
        tblPr.remove(existing)
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        border = OxmlElement(f"w:{edge}")
        border.set(qn("w:val"), "nil")
        borders.append(border)
    tblPr.append(borders)


def _furniture_table(container, left_text, include_page=False):
    table = container.add_table(rows=1, cols=2, width=Inches(6.12))
    table.autofit = False
    _remove_table_borders(table)
    table.columns[0].width = Inches(5.15)
    table.columns[1].width = Inches(0.97)
    for cell, width in zip(table.rows[0].cells, (Inches(5.15), Inches(0.97))):
        cell.width = width
    left = table.cell(0, 0).paragraphs[0]
    S._para_format(left, before=0, after=0, line=9, justified=False)
    S._set_run_fonts(left.add_run(left_text), S.SERIF, 8.5)
    if include_page:
        right = table.cell(0, 1).paragraphs[0]
        S._para_format(right, before=0, after=0, line=9, justified=False)
        right.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        _add_page_field(right)


def _minimize_paragraph(paragraph):
    paragraph.text = ""
    S._para_format(paragraph, before=0, after=0, line=1, justified=False)


def add_page_furniture(sec):
    sec.different_first_page_header_footer = True

    _minimize_paragraph(sec.first_page_header.paragraphs[0])
    _minimize_paragraph(sec.first_page_footer.paragraphs[0])
    _furniture_table(sec.first_page_footer, "Manuscript submitted to ACM", include_page=True)

    _minimize_paragraph(sec.header.paragraphs[0])
    _furniture_table(
        sec.header,
        "Momo: Desktop Companion to a Shared Virtual World",
        include_page=True,
    )

    _minimize_paragraph(sec.footer.paragraphs[0])
    footer = sec.footer.add_paragraph()
    S._para_format(footer, before=0, after=0, line=9, justified=False)
    S._set_run_fonts(footer.add_run("Manuscript submitted to ACM"), S.SERIF, 8.5)


def add_title_block(doc):
    S.title(doc, TITLE)
    for line in AUTHORS:
        p = doc.add_paragraph()
        S._para_format(p, before=2, after=0, line=11.5, justified=False)
        S._set_run_fonts(p.add_run(line), S.SANS, 9.4)
    S.subtitle(doc, SUBTITLE)

def add_abstract(doc):
    label = doc.add_paragraph()
    S._para_format(label, before=12, after=3, line=11.25, justified=False, keep_next=True)
    S._set_run_fonts(label.add_run("ABSTRACT"), S.SANS, 9, bold=True)
    abstract = S.para(
        doc,
        "Long work and study sessions create a need for brief, emotionally restorative breaks, "
        "yet many virtual pets become another service to manage: they demand attention, require "
        "app switching, or make social and memory boundaries unclear. We report the complete "
        "human-centered design journey of Momo, a desktop companion that began as a nine-person "
        "needfinding study and evolved through sketches, paper prototypes, a Figma mid-fidelity "
        "prototype, a stateful high-fidelity prototype, heuristic evaluation, and a functional "
        "multiplayer application. The final design combines a quiet Home where care actions take "
        "seconds with an optional shared meadow where the same customized pet can explore, meet "
        "residents and nearby players, interact under explicit permission, and create persistent "
        "exploration memories. The implementation uses React, TypeScript, Three.js, Vite, a Node.js "
        "WebSocket service, local and cloud saves, server-side movement and interaction validation, "
        "and a tested accessibility and safety baseline. We reflect on the central design tension - "
        "how to make a pet feel alive without turning companionship into obligation - and show how "
        "empirical findings repeatedly narrowed the scope from an unrestricted social simulation to "
        "a bounded, legible vertical slice. The final application demonstrates the intended value "
        "end to end while retaining explicit limits around device coverage, content scale, and "
        "production operations.",
        first_indent=False,
    )
    for run in abstract.runs:
        run.font.size = Pt(8)


def add_intro(doc):
    S.heading1(doc, "1 Introduction")
    S.heading2(doc, "1.1 Background and Motivation")
    S.para(
        doc,
        "Students and office workers already spend much of the day at a computer. A companion that "
        "lives near that work can provide a small emotional pause without requiring a new appointment, "
        "travel, or a long interaction. The opportunity is familiar: desktop pets, wellbeing apps, "
        "procedural characters, and social simulation games each contain part of the desired experience "
        "[1-7]. Those products also reveal the risks. A persistently visible character can become a "
        "source of clutter; progression systems can turn affection into maintenance; social presence can "
        "create pressure to reply; and memory can feel helpful in one moment and intrusive in another. "
        "Research on long-term relational agents shows that continuity depends on a coherent interaction "
        "history rather than on continuous talk [8]. Work on peripheral interaction similarly argues that "
        "digital information is most useful when it can remain at the edge of attention until needed [9].",
    )
    S.para(
        doc,
        "Our early research therefore did not ask how to add more features to a pet. It asked what makes "
        "a companion worth returning to without making it another task. That question led the team away "
        "from a productivity assistant with a pet skin and away from a continuously running social "
        "simulation. Instead, we pursued a small pause: visible care in the environment the user already "
        "occupies, with optional social activity and continuity that rewards shared moments without "
        "punishing absence.",
    )
    S.heading2(doc, "1.2 Target Users and Problem Statement")
    S.para(
        doc,
        "The primary users are university students and knowledge workers who spend long periods at a "
        "desktop or laptop, enjoy expressive digital characters, and want a short break that does not "
        "pull them into another productivity system. They may have abandoned a pet because of setup "
        "effort, repetitive maintenance, technical friction, or social pressure. A secondary context is "
        "a shared break in which two or more people want to see one another's pets, explore a light social "
        "space, and leave without coordinating schedules or disclosing private conversations.",
    )
    S.para(
        doc,
        "The problem statement stabilized as follows: how might we help computer users experience a "
        "recognizable, caring companion in short, self-directed moments, while preserving control over "
        "attention, social contact, memory, and personal information? This statement assumes neither that "
        "the pet should infer the user's emotions nor that richer behavior requires an unrestricted "
        "multi-agent system. It instead treats attention, continuity, identity, and trust as the core "
        "design materials.",
    )
    S.heading2(doc, "1.3 Final Solution at a Glance")
    S.para(
        doc,
        "The final application has two connected spaces. Home is a private, low-friction room with a "
        "large 3D pet, visible Fullness and Energy, quick feeding and rest, customization, room decoration, "
        "memories, and forgiving offline time. The shared Sunny Meadow is an optional first-person world "
        "entered with the same pet appearance and care state. Users can explore 27 zones, discover Field "
        "Notes, follow an authored Meadow Trail, meet deterministic residents and other players, use "
        "permission-aware pet interactions, chat, change synchronized weather, complete a shared fetch "
        "activity, and visit seasonal destinations. Accounts add versioned cloud saves, recovery across "
        "devices, moderation, and safety controls, while guest play keeps the course demonstration "
        "immediately accessible.",
    )
    S.para(
        doc,
        "The final product is intentionally described as a production-inspired course vertical slice, "
        "not a commercial MMO. It demonstrates the complete product chain that earlier assignments could "
        "only simulate: care changes world capability, appearance persists across spaces, social actions "
        "are validated by a server, exploration leaves durable traces, and rendering and access have "
        "explicit budgets. The remaining gaps are equally explicit: real-device thermal evidence, "
        "managed-database failover, full dynamic-body server physics, transparent sharding, and the "
        "staffing and legal work required for live operations.",
    )


def add_needfinding(doc):
    S.heading1(doc, "2 Needfinding and Problem Definition")
    S.heading2(doc, "2.1 Research Process and Participants")
    S.para(
        doc,
        "We used a questionnaire and nine semi-structured interviews to understand prior virtual-pet use, "
        "abandonment, companionship, personality, memory, growth, social behavior, privacy, devices, and "
        "payment. The questionnaire received 33 responses. Nine respondents were interviewed online over "
        "Tencent Meeting; recordings lasted 24 to 44 minutes and averaged about 30 minutes. The purposive "
        "sample included people with no sustained pet use, former desktop-pet users, an AI companion-device "
        "user, a social virtual-pet user, and current virtual-pet users. P01 to P07 were audio recorded; P08 "
        "and P09 supplied video recordings. All participants signed consent forms before recording, and all "
        "evidence below is reported with participant codes and paraphrased observations.",
    )
    S.para(
        doc,
        "The sample was intentionally diverse in experience but limited in size and recruited from people "
        "already interested in the topic. It cannot represent all potential users, and note volume is not "
        "treated as a vote count. Instead, interviews were used to expose recurring tensions and boundary "
        "conditions that a prototype would need to satisfy. The analysis generated 246 individual observation "
        "notes. All five team members clustered them in a three-hour affinity-mapping session, first organizing "
        "by mentioned feature and then re-reading the material to merge narrower categories into eight working "
        "clusters. The later clusters described underlying concerns such as value, obligation, ownership, "
        "permission, continuity, initiative, social noise, and limited access.",
    )
    S.heading2(doc, "2.2 Key Findings")
    S.para(
        doc,
        "The strongest finding was that usefulness and character identity had to coexist. Participants P02, "
        "P07, and P08 wanted more than decoration, while P03 questioned whether a companion should also act as "
        "an assistant and P04 wanted connected tools to remain secondary. A pet that offered only utility lost "
        "its emotional reason to exist; a pet that offered only visual novelty was easy to abandon. The design "
        "therefore needed a recognizable character whose value came from relationally meaningful behavior rather "
        "than from a dashboard of productivity features.",
    )
    S.para(
        doc,
        "Availability mattered, but only when it did not become an obligation. P01 rejected scheduled contact, "
        "P04 wanted protection during focused work, and P05 and P09 preferred approaching the pet themselves. "
        "This ruled out an always-demanding presence. The interaction needed to be visible enough to be noticed "
        "and optional enough to be ignored. A second nuance concerned memory: P01 wanted important events "
        "remembered but ordinary details forgotten, P06 disliked repetition, and P09 disliked forced callbacks. "
        "Remembering everything was not the same as understanding the user. Relevance and control had to decide "
        "whether continuity felt meaningful.",
    )
    S.para(
        doc,
        "Ownership also did not mean beginning with a blank character. P01 preferred an established identity, "
        "P06 wanted gradual adaptation, and P09 found full character creation tedious. A coherent starting "
        "character could provide recognizability while customization supported the feeling that the pet was "
        "mine. Social behavior showed the same boundary pattern. P03, P05, and P08 saw potential in multi-pet "
        "interaction, but P02 preferred bounded behavior, P07 objected to mixing pet-to-pet messages into a "
        "private conversation history, and P08 worried about excessive activity. Social richness depended on "
        "intelligibility and permission, not on unrestricted autonomy.",
    )
    S.para(
        doc,
        "Finally, attachment required continuity without compulsory maintenance. P01 opposed repetitive "
        "maintenance, P07 accepted optional progression but anticipated distress if a pet disappeared, and P09 "
        "wanted continuing exploration. The design implication was not to remove care. It was to make care "
        "forgiving, visible, and recoverable, so that returning after absence produced a state to repair rather "
        "than a punishment to avoid. Table 1 summarizes how the main evidence became design requirements.",
    )
    S.table(
        doc,
        {
            "caption": "Table 1. Research evidence and the requirement it produced for the final application.",
            "cols": ["Evidence from needfinding", "Design requirement carried forward"],
            "widths": [3.05, 3.05],
            "rows": [
                (
                    "Participants wanted a short break inside existing work; app switching and clutter were major barriers.",
                    "Keep care visible and completable in seconds inside Home; make deeper play optional.",
                ),
                (
                    "Repetitive maintenance, streak pressure, and disappearance anxiety reduced attachment.",
                    "Use forgiving time-based state, no streak punishment, no pet death, and no irreversible loss.",
                ),
                (
                    "A stable identity was easier to love than a blank creation wizard.",
                    "Start with ten coherent companions and support gradual customization rather than mandatory setup.",
                ),
                (
                    "Memory was valued when selective and controlled, not when it recalled everything.",
                    "Separate private care and memories from shared social play; make durable traces user initiated.",
                ),
                (
                    "Social activity was interesting only when observable, bounded, and easy to leave.",
                    "Use explicit entry, nearby awareness, permission checks, target locks, visible exits, and local hide/block/report controls.",
                ),
                (
                    "Trust depended on concrete limits to access and unclear social visibility was intrusive.",
                    "Do not store passwords, keep social evidence bounded, validate interactions on the server, and provide moderation and account deletion.",
                ),
            ],
        },
    )
    S.heading2(doc, "2.3 Problem Definition")
    S.para(
        doc,
        "The final problem definition combined the six insights into one experience claim: a virtual pet should "
        "create a small emotional pause in the user's current environment, preserve a recognizable relationship "
        "over time, and make social contact optional and legible. This claim excluded several tempting but "
        "unsupported directions. The pet would not attempt to infer emotion, would not interrupt focused work on "
        "its own initiative, would not create a second productivity dashboard, and would not treat unlimited "
        "autonomous conversation as the definition of personality. Those exclusions became design constraints, "
        "not deferred features.",
    )


def add_ideation(doc):
    S.heading1(doc, "3 Ideation and Concept Development")
    S.heading2(doc, "3.1 From Points of View to Alternatives")
    S.para(
        doc,
        "We converted the findings into three points of view. The first concerned a recognizable character: "
        "users needed to understand personality through consistent social behavior, not only through appearance "
        "or a profile. The second concerned a lively world without loss of control: spontaneous interaction was "
        "appealing only when users could decide when to observe or limit it. The third concerned continuity "
        "without confused conversation spaces: private memory needed to remain distinct from social messages and "
        "events. These points of view produced 18 how-might-we questions. Three carried the concept work forward: "
        "reveal personality through behavior across social situations; let users enjoy a lively multi-pet world "
        "while preserving attention control; and preserve intimacy without allowing private information to enter "
        "unwanted social contexts.",
    )
    S.para(
        doc,
        "Each selected question was expanded into twelve ideas. The team then grouped ideas by the experience "
        "they created rather than by feature type, producing four distinct directions: Pet Neighborhood, Quiet "
        "Pet Stories, Memory Companion, and Pet Social Playground. Keeping the directions separate prevented the "
        "team from folding every interesting idea into an unmanageable product. It also made the trade-off between "
        "ambient companionship, narrative distance, memory intimacy, and social play explicit.",
    )
    S.heading2(doc, "3.2 Concept Selection")
    S.para(
        doc,
        "The concept matrix weighted personality expression and social experience at 20 percent each, low "
        "disruption and user control at 20 percent, privacy and memory boundaries at 15 percent, long-term "
        "companionship at 15 percent, and prototype feasibility at 10 percent. Scores were the team's design "
        "judgment, not participant ratings. Pet Social Playground received 4.45, Pet Neighborhood and Quiet Pet "
        "Stories received 4.30 each, and Memory Companion received 3.80. The result was close. Social Playground "
        "won because it made personality observable in a bounded situation that could be demonstrated in a small "
        "prototype, but its weakest criterion was long-term continuity. That weakness directly shaped the next "
        "design step: the final concept needed a private, everyday core, not only a sequence of social mini-games. "
        "Table 2 reports the weighted matrix used for this decision.",
    )
    S.table(
        doc,
        {
            "caption": "Table 2. Weighted concept-selection matrix from Assignment 1.",
            "cols": ["Criterion", "Weight", "Neighborhood", "Quiet Stories", "Memory", "Playground"],
            "widths": [1.88, 0.62, 1.10, 0.80, 0.65, 0.95],
            "rows": [
                ("Personality expression", "20%", "5", "4", "4", "5"),
                ("Social experience", "20%", "5", "4", "2", "5"),
                ("Low disruption and user control", "20%", "4", "5", "4", "5"),
                ("Privacy and memory boundaries", "15%", "3", "4", "5", "4"),
                ("Long-term companionship", "15%", "5", "4", "5", "3"),
                ("Prototype feasibility", "10%", "3", "5", "3", "4"),
                ("Weighted total / 5", "100%", "4.30", "4.30", "3.80", "4.45"),
            ],
        },
    )
    S.heading2(doc, "3.3 Reframing the Selected Concept")
    S.para(
        doc,
        "Assignment 1 proposed a Pet Social Playground in which two pets would build a tower, respond differently "
        "to failure, and later recall the shared event. Assignment 2 preserved the value proposition - understand "
        "the pet through behavior without surrendering attention or private conversation - but changed the primary "
        "surface. Ten hand-drawn sketches compared a personal desktop companion with a social shared-world pet. "
        "The personal option avoided app switching and social pressure, while the social option supplied variety, "
        "another character, and a reason to return. Paper testing favored the play-together variant over a diary-only "
        "experience, but the social flow also introduced invitation, refusal, records, and several more states.",
    )
    S.para(
        doc,
        "The team therefore selected the personal companion as the core experience and the shared world as an "
        "optional second layer. This was not a retreat from the social insight. It was a response to the evidence "
        "that attention and privacy are the limiting resources. Home carries everyday continuity; the meadow "
        "carries social discovery and novelty. A user can complete the core value without entering the shared "
        "space, and a user who enters finds a bounded world rather than an unrestricted conversation system. This "
        "two-layer structure remained stable through the final application.",
    )
    S.para(
        doc,
        "Competitive review supported the same restraint. VPet-Simulator and Desktop Mate show the appeal of "
        "highly visible characters and expressive direct interaction [1,2]. Finch shows how a companion can frame "
        "self-care and small adventures [3,4], while Peridot and The Sims demonstrate procedural character identity "
        "and social relationships [5-7]. We took interaction immediacy and visible personality from these patterns. "
        "We did not adopt mission-heavy routines, always-on social obligation, or product claims that require a "
        "large live-service team. Social play is used as a voluntary interaction frame, not as an extrinsic "
        "reward layer that replaces the relationship [10]. The differentiation is the combination of a quiet "
        "desktop core, optional social play, state continuity, and explicit boundaries around attention and data.",
    )


def add_evolution(doc):
    S.heading1(doc, "4 Design Evolution")
    S.heading2(doc, "4.1 Sketches and Paper Prototype")
    S.para(
        doc,
        "The first design phase produced ten sketches, five for each alternative. Alternative A placed the pet "
        "beside work and emphasized care, status, customization, and a personal room. Alternative B placed the pet "
        "in a shared park and emphasized visits, invitations, cooperation, and a diary. The sketches were not treated "
        "as a vote. They were used to make assumptions visible: whether users would understand the difference between "
        "Home and Play, whether feeding produced a perceptible end state, and whether a diary-only social experience "
        "felt like interaction.",
    )
    S.para(
        doc,
        "A four-page paper prototype was tested with two target users using think-aloud sessions. A team member "
        "acted as the computer, one facilitator gave a hint only after a real stall, and one observer logged success, "
        "independence, errors, quotes, and timestamps. The key problems were informational rather than feature-related. "
        "Both participants hesitated over the PET and Play labels, P02 could not tell whether feeding had completed, "
        "and Home versus Play remained ambiguous. The test also exposed the limitations of paper: small text, no "
        "persistent state, no transitions, and no reliable indication of the current frame. Those limitations set the "
        "requirements for the interactive mid-fidelity prototype.",
    )
    S.heading2(doc, "4.2 Interactive Mid-Fidelity")
    S.para(
        doc,
        "The mid-fidelity prototype was built in Figma as 20 frames plus a style guide at 1440 x 900. It added "
        "three starting points, modal panels, 300 ms transitions, confirmation toasts, and interactive components "
        "for personality and color. The three flows were Quick Feed, Customize, and Visit Sunny Park. Each flow had "
        "an explicit completion state: a fed pet with Fullness 90 percent, a saved appearance branch, or a park "
        "visit with Bond 70 and a diary entry. Features that were only mocked were visibly labeled rather than hidden, "
        "which was important because the later heuristic evaluation needed to distinguish a design fault from a "
        "missing implementation.",
    )
    S.para(
        doc,
        "The first visual system used Inter on an 8-point grid and a role-based palette: coral for the primary "
        "action, teal for affirmation, amber for energy, blue for secondary information, and ink for text. Gestalt "
        "principles guided grouping and enclosure. This system made the flows legible, but evaluation later criticized "
        "decoration that competed with actions and small supporting text that became difficult to read at desktop "
        "distance. The visual direction therefore changed again in high fidelity, while the information architecture "
        "and task set remained stable.",
    )
    S.heading2(doc, "4.3 Stateful High-Fidelity Prototype")
    S.para(
        doc,
        "The next prototype moved from Figma to a running React application. React, TypeScript, Vite, Three.js, "
        "Tailwind, and Radix replaced click-through frames. A single persisted store became the source of truth for "
        "Fullness, Energy, friendship, appearance, room furniture, and memories. The park changed from a scripted "
        "sequence to an explicit phase machine with idle, declined, ready, playing, and completed states. That change "
        "was structural: the header, activity result, and diary could no longer disagree because they read the same "
        "state, and every state had a visible exit.",
    )
    S.para(
        doc,
        "The high-fidelity visual system moved toward a calmer monochrome surface with muted clay accents reserved "
        "for care. Color was left to the pet and rooms, and a serif display face separated narrative language from "
        "controls. Ten companions, per-part dyeing, tintable accessories, personality sliders, five park activities, "
        "an editable diary, quiet mode, and reduced motion made all three flows interactive. The system still lived "
        "only in the browser's local storage, however. It did not yet include accounts, real multiplayer, a server, "
        "mobile controls, or a world larger than a single park scene.",
    )
    S.para(
        doc,
        "The high-fidelity prototype also stopped at a simulated social boundary. Every user played in the same "
        "browser session, every peer was an authored character, and every network condition was assumed to be "
        "healthy. Those omissions were acceptable for testing interaction logic, but they could not answer the "
        "questions that mattered most to the selected concept: whether a customized pet could remain recognizable "
        "at a distance, whether two people could share one event without contradictory feedback, and whether the "
        "world could remain responsive when rendering, state, and social information were all live.",
    )
    S.para(
        doc,
        "The final phase therefore used the prototype as a behavioral specification rather than as a visual "
        "template. The three flows stayed intact, but each was translated into infrastructure: persistence became "
        "versioned local and cloud saves; the park became an interest-managed WebSocket world; nearby interaction "
        "became server-validated distance, permission, and target locking; and reflection became a shared rendering "
        "and accessibility budget. This translation is where the largest technical effort occurred and where the "
        "final application differs most from the Assignment 2 deliverable. Fig. 1 summarizes the progression "
        "across the four design representations.",
    )
    S.figure(
        doc,
        {
            "path": str(FIG / "fig1_design_evolution.jpg"),
            "caption": (
                "Fig. 1. Design evolution across the course: paper sketches, interactive Figma mid-fidelity, "
                "stateful high-fidelity prototype, and the final shared application."
            ),
            "width": 5.10,
        },
    )
    S.heading2(doc, "4.4 From Prototype to Final Application")
    S.para(
        doc,
        "The final phase preserved the design logic but changed the technical scope. Home retained the quiet "
        "care loop. The single park became Sunny Meadow, a persistent first-person space with 27 zones, residents, "
        "nearby players, map and waypoint systems, weather, shared activities, and seasonal destinations. The pet "
        "was rebuilt in the world from the same model, dye zones, proportions, and accessory placement used in Home. "
        "Fullness, Energy, mood, sleep, independence, and curiosity now influenced whether the pet could play, how "
        "quickly it moved, and how far it wandered. The prototype's local state became the bridge between spaces, "
        "and the shared world became a demonstrable product rather than a simulated screen sequence.",
    )
    S.para(
        doc,
        "This final expansion was not a feature contest. Each addition answered a requirement already present in "
        "the research or evaluation. Continuity required the pet to remain recognizable in the world. Social "
        "legibility required distance, permission, and target feedback. Memory required durable exploration traces "
        "rather than an unrestricted chatbot. Attention control required optional entry, visible exits, quality "
        "settings, quiet mode, and forgiving care. The result is a coherent two-space experience with a narrow, "
        "testable boundary.",
    )


def add_refinement(doc):
    S.heading1(doc, "5 Refinement and Iteration")
    S.heading2(doc, "5.1 Heuristic Evaluation")
    S.para(
        doc,
        "Following a consolidated heuristic-evaluation procedure [12], four team members independently evaluated "
        "the mid-fidelity prototype in two passes. In the first pass, "
        "they completed the three task flows as users. In the second, they checked the interface against the course's "
        "twelve heuristics. The four individual lists contained 68 findings. The team consolidated them by screen "
        "and control into 26 violations: 2 cosmetic, 16 minor, 8 major, and none at severity 4. Eight severity-3 "
        "problems formed the immediate work list. Five were in the social flow, confirming that adding a second layer "
        "increased state and exit complexity.",
    )
    S.para(
        doc,
        "The evaluation clustered into four themes. State consistency failed when friendship reset between screens "
        "or the diary recorded an activity that had not happened. Exits and selection failed when invitation, "
        "activity, and result screens had no visible way back and personality rows cycled rather than selecting a "
        "level. Language failed when Play meant several different actions and refusal wording reversed the actor. "
        "Accessibility failed when selection relied on color alone, text was small or low contrast, and the prototype "
        "was mouse-only. Nine findings were independently reported by all four evaluators, which increased confidence "
        "that they represented real interaction problems rather than stylistic preference.",
    )
    S.heading2(doc, "5.2 Design Responses")
    S.para(
        doc,
        "The first structural response was one state model and one write path. Friendship, diary content, and saved "
        "appearance were read from and written to the same store. The second was an explicit park state machine. Give "
        "Luna some space left the invitation, Cancel activity returned to the list, and Skip diary kept the friendship "
        "while closing the record. Each exit stated what it preserved. Personality selection moved from cycling "
        "segments to continuous sliders labeled with the current level, and a selected companion received a check "
        "mark as well as a border.",
    )
    S.para(
        doc,
        "Accessibility became a build requirement rather than a cleanup pass. Interactive elements became native "
        "buttons, inputs, and sliders; the companion became keyboard focusable; progress values were exposed; status "
        "changes used a polite live region; and quiet mode or reduced-motion preferences could stop decorative "
        "animation while preserving information. The accessibility baseline follows the perceivable, operable, "
        "understandable, and robust principles of WCAG 2.2 [11]. These changes directly addressed the finding that mouse-only "
        "interaction blocked every flow. Table 3 connects the main pre-implementation findings to the evidence that "
        "the final application retained the fix.",
    )
    S.table(
        doc,
        {
            "caption": "Table 3. Major refinement areas and the evidence in the final application.",
            "cols": ["Refinement area", "Final implementation and evidence"],
            "widths": [2.15, 3.95],
            "rows": [
                (
                    "Single source of truth",
                    "One persisted application state drives care, appearance, room, field notes, Meadow Trail, and cloud-save payloads; stale cloud writes return a conflict instead of overwriting.",
                ),
                (
                    "Visible exits and recovery",
                    "Home, entry, world, map, nearby, chat, photo, and activity surfaces have explicit close, back, cancel, retry, or leave states; reconnect and auth-required states are shown in the world transport label.",
                ),
                (
                    "Clear social boundaries",
                    "Distance is shown before interaction; users control whether others may pet their companion; server target locks prevent concurrent conflicts; hide, block, report, mute, kick, and ban paths exist.",
                ),
                (
                    "Accessible interaction",
                    "Keyboard focus, labeled controls, map focus trap and restoration, live regions, color-safe selection, reduced motion, and touch targets were implemented and checked by automated smoke tests.",
                ),
                (
                    "Progress without pressure",
                    "Offline fullness and energy change are capped; no pet death, streak loss, or absence penalty exists; visit-day milestones and keepsakes are non-punitive and permanent.",
                ),
                (
                    "Performance as experience",
                    "Adaptive resolution, static batching, LOD and distance animation decisions, soft character shadows, quality modes, and a production-preview frame-tail gate preserve responsiveness.",
                ),
            ],
        },
    )
    S.heading2(doc, "5.3 Iteration After Implementation")
    S.para(
        doc,
        "Implementation exposed problems that a visual prototype could not. Real browser sessions revealed state "
        "ownership races, reconnect continuity, and session duplication. The team added stable guest and account "
        "identity, refresh restoration for zone, position, view, waypoint, selection, and challenge, and exponential "
        "reconnect with a BroadcastChannel fallback. Real multiplayer revealed that client-only movement was easy to "
        "spoof and inconsistent across peers. A generated collision manifest with 549 static compound segments now "
        "lets the server validate speed, overlap, vertical envelopes, and zone travel, returning reasoned corrections "
        "rather than trusting the client.",
    )
    S.para(
        doc,
        "Rendering also became a design problem. A large 3D world competes for the attention and device resources "
        "that the product uses to create calm. The implementation added adaptive real-time resolution, batching, "
        "distance-based animation updates, player-following shadows, and three quality modes. A texture-codec A/B test "
        "found that an all-WebP pass regressed frame tails on one hero tree; restoring JPEG for that asset reduced "
        "the median p95 from 24.6 ms to a stable 18.8-21.4 ms range. The final production-preview Sakura baseline "
        "measured 58.58 FPS with an 18.0 ms p95 and 18.3 ms p99 on the test machine. This is hardware-specific "
        "evidence, not a guarantee for every device.",
    )
    S.para(
        doc,
        "Safety generated another iteration. A local report button was not enough once users could share a world. "
        "Signed-in reports now enter a moderator queue with evidence, appeals, action history, and revocation. The "
        "world server refreshes sanctions and enforces mutes and bans independently of client state. The team also "
        "kept data boundaries narrow: no passwords are stored, one-time tokens are hashed, WebSocket tickets are "
        "short lived, chat bodies are not copied into moderation evidence, and account export and deletion are "
        "available. These choices are not a claim of legal completeness, but they make the prototype's trust "
        "posture visible and testable.",
    )
    S.heading2(doc, "5.4 What Remained Stable")
    S.para(
        doc,
        "Across four representations - paper, Figma, high-fidelity React, and the final multiplayer application - "
        "the design logic remained unusually stable. The user needs stayed compact: see the pet, care quickly, make "
        "the character recognizable, choose when to be social, and keep continuity trustworthy. The implementations "
        "grew, but every major expansion had a traceable research or evaluation justification. The central negative "
        "constraints also held: no forced daily streak, no pet disappearance, no unrestricted autonomous "
        "conversation, no automatic mixing of private memory and social history, and no hidden claim of production "
        "readiness.",
    )


def add_final_application(doc):
    S.heading1(doc, "6 Final Application")
    S.heading2(doc, "6.1 Target Context and Supported Flows")
    S.para(
        doc,
        "The target device is a desktop or laptop browser with WebGL enabled. The tested desktop viewport is "
        "1440 x 900, with responsive support down to a 390 x 844 mobile viewport. Desktop users rely on keyboard and "
        "pointer input; mobile users receive on-screen movement, jump, map, chat, and camera controls. The context is "
        "a short break during work or study, plus an optional longer exploration session. The application is "
        "reviewable locally with npm ci and npm run dev:world, and guest play remains available without an account. "
        "Table 4 maps the four core flows to their observable completion states.",
    )
    S.table(
        doc,
        {
            "caption": "Table 4. Core flows and their completion evidence in the final application.",
            "cols": ["Flow", "User goal", "End state and system response"],
            "widths": [1.15, 1.75, 3.20],
            "rows": [
                (
                    "F1 Quick care",
                    "Check the companion and respond in seconds.",
                    "Choose food or rest, see animated consumption or sleep, observe updated Fullness or Energy, and receive a named status change.",
                ),
                (
                    "F2 Identity",
                    "Make the companion recognizable and carry it into the world.",
                    "Select a species, tint body regions, place an accessory, adjust size and personality, save explicitly, and see the same appearance at world entry.",
                ),
                (
                    "F3 Shared break",
                    "Explore, discover, and interact without losing control.",
                    "Enter with a nickname, move in first or third person, open the map, set a waypoint, add a Field Note, approach a peer or resident, and complete a permission-aware interaction.",
                ),
                (
                    "F4 Continuity",
                    "Return later or on another device without losing progress.",
                    "Restore the last safe world state; optionally sign in, migrate a guest save, resolve a cloud revision conflict, and export or delete the account.",
                ),
            ],
        },
    )
    S.para(
        doc,
        "The supported interaction model is intentionally narrow. The browser client requires WebGL and a "
        "current desktop browser; desktop input uses a keyboard, pointer, and pointer lock, while the mobile "
        "layout provides touch movement, jump, map, chat, and camera controls at a 390 x 844 viewport. Guest "
        "play is available without setup. Account mode adds the same save through a configured identity service, "
        "but the review path remains functional when email, OAuth, or Postgres credentials are absent.",
    )
    S.para(
        doc,
        "Functional scope is defined by observable completion rather than by screen count. A care action must "
        "change a named state, customization must survive reload and world entry, exploration must create a "
        "persistent Field Note, and a social action must receive a server response or an explicit local-fallback "
        "response. These conditions make the final application reviewable without requiring external production "
        "infrastructure.",
    )
    S.para(
        doc,
        "The persistence boundary is equally explicit. A guest save is local and immediately removable; an "
        "authenticated save is versioned on the server. Every cloud write carries a revision, and a stale write "
        "returns a conflict instead of silently overwriting another device. The account path stores no password, "
        "uses HttpOnly SameSite cookies and CSRF checks, and treats chat bodies as transient rather than as "
        "cloud-save content.",
    )
    S.para(
        doc,
        "Fig. 2 shows the two sides of the entry boundary: private care remains visible in Home, while the "
        "world-entry screen exposes the state that will persist into the shared space.",
        keep_next=True,
    )
    S.figure(
        doc,
        {
            "path": str(FIG / "fig2_home_entry.jpg"),
            "caption": (
                "Fig. 2. Home presents care at a glance, while the world-entry screen shows that appearance, "
                "Fullness, Energy, and Field Notes are carried into the shared meadow."
            ),
            "width": 6.05,
        },
    )
    S.heading2(doc, "6.2 Home: Care Without a Dashboard")
    S.para(
        doc,
        "Home opens with one large scene, one care card, and three low-commitment routes: customize, take the pet "
        "outside, or revisit memories. Fullness and Energy are readable at a glance, and the interface explains the "
        "effect of a snack before it is chosen. Feeding shows the food in the 3D scene, animates a three-bite sequence, "
        "and reports the previous and new value. Rest lowers the room light and recovers energy. Care controls are "
        "disabled during animation so a reward cannot be collected twice. The interface does not present a daily "
        "checklist or streak. The pet remains recoverable after absence, and first-week keepsakes are permanent "
        "recognition rather than currency for compliance.",
    )
    S.para(
        doc,
        "Customization supports ten species, per-part dyeing, accessories, size, pronouns, and personality traits. "
        "The room adds movable furniture with validation, undo, persistence, and a studio theme. These features "
        "support ownership without forcing a long setup. The initial pet is already a coherent character, and the "
        "studio frames changes as an optional act of expression. The same data then travels into the shared world, "
        "which is the strongest continuity proof in the final application.",
    )
    S.heading2(doc, "6.3 Sunny Meadow: A Shared World With a Legible Edge")
    S.para(
        doc,
        "The shared world is one logical public meadow rather than a room list or host model. It spans roughly "
        "168 meters and 27 zones, including a Welcome Plaza, Play Garden, Festival Green, Lavender Farm, Sunrise "
        "Terrace, Crystal Falls, Starfall Ridge, Cedar Pass, Jacaranda Station, and four seasonal destinations. "
        "Sixteen groups of deterministic residents patrol from a shared clock, so different browser tabs encounter "
        "the same authored population. The world opens in first person; users can switch to third person, run, jump, "
        "sit, wave, cheer, dance, point, throw, and direct pet tricks.",
    )
    S.para(
        doc,
        "Exploration uses a full-screen map, POIs, player and pet markers, undiscovered-zone styling, and "
        "waypoints. Entering a new zone writes a Field Note, and the map and Home card show discovered progress out "
        "of 20. The three-stop Meadow Trail adds a complete objective loop: visit Wildflower Rise, sit beneath the "
        "Great Oak, and return to the Welcome Plaza. Progress is visible, persists locally and in cloud saves, writes "
        "a memory on completion, and can be replayed without deleting the earlier record. This is a deliberate attempt "
        "to make progress feel like a story of exploration rather than a generic checklist.",
    )
    S.para(
        doc,
        "Navigation feedback is duplicated across map and world coordinates. The minimap, full map, player "
        "arrow, pet marker, waypoint line, and destination ring read from one coordinate model; selecting a "
        "point of interest changes the same waypoint state used by the HUD. This avoids the common failure in "
        "prototypes where the map, scene, and objective card disagree about the user's current location.",
    )
    S.para(
        doc,
        "The authored trail adds a finite objective without converting exploration into a daily obligation. Each "
        "step is visible, can be marked as the next waypoint, and is recoverable through normal play or demo "
        "travel. Completion writes a memory and offers replay without deleting the previous record, so progress "
        "supports continuity while remaining revisitable.",
    )
    S.para(
        doc,
        "Fig. 3 illustrates the exploration-to-connection sequence. A nearby target is selected before "
        "interaction, and the resulting panel exposes distance, permission, and the currently available actions.",
        keep_next=True,
    )
    S.figure(
        doc,
        {
            "path": str(FIG / "fig3_world_social.jpg"),
            "caption": (
                "Fig. 3. The shared world supports first-person exploration and nearby social awareness. "
                "Interaction controls are shown only after selection, include distance and permission state, "
                "and report server outcomes in the scene."
            ),
            "width": 6.05,
        },
    )
    S.heading2(doc, "6.4 Social Interaction and Safety")
    S.para(
        doc,
        "A nearby list and clickable 3D entities reveal another player or pet before action. The interface shows "
        "distance, available actions, and whether the pet is currently sharing a moment with someone else. The "
        "server validates range and uses a per-target lock so two clients cannot produce contradictory responses. "
        "Users can choose whether others may pet their companion, block another display name locally, hide a player, "
        "or report an incident. World and nearby chat use rate and length limits, quick phrases, timestamps, and "
        "speech animations. Synchronized weather, photo mode, and a shared fetch challenge provide optional reasons "
        "to be together without turning every encounter into a scheduled event.",
    )
    S.para(
        doc,
        "Safety is layered rather than delegated to a single button. Local controls protect the individual client; "
        "the server enforces distance, locks, and account session ownership; signed-in reports feed a moderator queue; "
        "and mute, kick, ban, appeal, and sanction revocation are auditable. The current persistent sanction identity "
        "uses the meadow display name, and staffing and jurisdiction-specific retention remain operator work. The "
        "team reports these limits directly because social trust depends on clarity about what the system can and "
        "cannot guarantee.",
    )
    S.heading2(doc, "6.5 Accounts, Persistence, and Recovery")
    S.para(
        doc,
        "Guest play uses local storage and remains the fastest path to the experience. Signing in through an email "
        "magic link or GitHub OAuth upgrades the guest save into a versioned cloud save. The application stores no "
        "password. Account sessions use HttpOnly SameSite cookies, CSRF checks, hashed one-time tokens, rate limits, "
        "and short-lived signed WebSocket tickets. A stale cloud revision returns a conflict rather than silently "
        "overwriting another device. Settings lets the user reload the cloud version or explicitly keep the current "
        "device after reading the latest revision. Account export and deletion are available in the same surface.",
    )
    S.para(
        doc,
        "Refresh and network loss are treated as expected states. The client restores the last safe position, zone, "
        "view mode, waypoint, selection, and active challenge. WebSocket is the primary transport; a same-origin "
        "BroadcastChannel fallback keeps a two-tab course demonstration usable when the server is absent. The transport "
        "label exposes connecting, reconnecting, offline, and auth-required states. The UI never pretends that the "
        "local fallback has the same security or capacity properties as the server.",
    )
    S.heading2(doc, "6.6 Seasonal Content and Visual Identity")
    S.para(
        doc,
        "Four authored destinations extend the world without changing its interaction model: Spring Art Studio, "
        "Autumn Maple Island, Winter Hot Spring, and Sakura Waterside Room. Each is a spatial reward reached through "
        "the same map and travel systems. Seasonal color, props, lighting, and ambient effects change the reason to "
        "explore while preserving the user's learned controls. The visual strategy is intentionally cohesive: a warm, "
        "soft 3D world with restrained interface chrome, a few hero props, and color concentrated in the pet and "
        "environment rather than in buttons.",
    )
    S.para(
        doc,
        "Fig. 4 shows the four seasonal destinations using the same map, pet identity, and interaction grammar.",
    )
    S.figure(
        doc,
        {
            "path": str(FIG / "fig4_seasonal.jpg"),
            "caption": (
                "Fig. 4. Seasonal destinations broaden exploration while keeping one map, one pet identity, "
                "and one interaction grammar."
            ),
            "width": 6.05,
        },
    )
    S.heading2(doc, "6.7 Implementation Architecture")
    S.para(
        doc,
        "The client uses React 19 and TypeScript with Vite. Three.js renders Home and the shared world, with GLB "
        "assets authored in Blender and validated for skins, bones, clips, materials, and triangle budgets. The "
        "interface uses Radix and Tailwind primitives. A Node.js service provides WebSocket presence, chat, weather, "
        "shared activity, movement validation, moderation enforcement, health and metrics endpoints, and account "
        "APIs. File mode supports a single-process course deployment; Postgres mode provides the production-oriented "
        "schema. The codebase has no runtime CDN dependency for the playable build.",
    )
    S.para(
        doc,
        "The networking design uses a 64-client production envelope, a same-zone or 42-meter interest set, and "
        "radius-bucket candidate indexes. Nearby peers receive one full snapshot followed by compact deltas. A "
        "nearest-20 visibility cap controls dense groups, and clients interpolate accepted snapshots rather than "
        "jumping between packets. Static batching, adaptive resolution, distance-based animation updates, and "
        "player-following shadows keep the scene within a frame budget. The world data contract, collision manifest, "
        "map, POIs, residents, routes, weather, and chat limits are checked before a build is accepted.",
    )
    S.heading2(doc, "6.8 Technical Decisions and Challenges")
    S.para(
        doc,
        "The hardest continuity problem was identity transfer. The final world does not use separate pet assets; "
        "it reconstructs the Home species, per-part colors, proportions, and accessory placement, removes Home-only "
        "base geometry, and re-grounds the body on terrain. Care state becomes capability: an overly hungry or tired "
        "pet cannot start active play, energy changes movement, sleep changes animation, and personality changes "
        "follow distance and wandering range. This makes the pet feel like the same character rather than a themed "
        "avatar.",
    )
    S.para(
        doc,
        "The hardest social problem was authority. If each client decides distance, ownership, and interaction "
        "success, the shared world becomes inconsistent and easy to spoof. The server validates collisions, speed, "
        "vertical envelopes, zones, target locks, session ownership, chat limits, and sanctions. The remaining gap is "
        "full dynamic-body simulation and replay-protected commands. The team chose a narrow authoritative slice "
        "rather than claiming that a course prototype already has commercial MMO infrastructure.",
    )
    S.para(
        doc,
        "The hardest quality problem was making the application reviewable under time and resource constraints. "
        "Every major claim has a reproducible command or artifact: data contracts, asset validation, production "
        "build, runtime asset policy, auth and cloud-save smoke tests, movement and session tests, moderation, "
        "accessibility, device emulation, load, performance, and a 30-minute soak harness. The requirement matrix "
        "records 248 verifiable requirements: 185 implemented, 34 partial, and 29 design or future items at the time "
        "of writing. Table 5 summarizes the resulting evidence and its remaining boundary conditions.",
    )
    S.heading2(doc, "6.9 Verification and Quality Evidence")
    S.para(
        doc,
        "During final preparation, the production build completed successfully, the world-data checker passed with "
        "27 zones, 27 POIs, 16 resident groups, collision and surface contracts, and chat limits, the playable-runtime "
        "check passed with nine local-runtime HTML files, and all seven Blender-authored world assets plus six CC0 "
        "external props passed validation. Code lint passed when the ignored local scratch directory was excluded. "
        "The repository also contains smoke tests for the task flows, multiplayer, accounts, save conflicts, "
        "moderation, accessibility, mobile emulation, interest management, rendering, movement, and long-run soak.",
    )
    S.para(
        doc,
        "The verification strategy is layered. Static contracts check world identifiers, bounds, POIs, routes, "
        "weather, collision manifests, and chat limits before runtime. Asset validation reads GLB geometry, skin "
        "accessors, bone counts, animation clips, material counts, texture dimensions, and triangle budgets. "
        "Production builds then run browser smokes for care, customization, map, multiplayer, accounts, cloud "
        "saves, moderation, accessibility, and reconnect behavior.",
    )
    S.para(
        doc,
        "Two categories of evidence remain separate. Reproducible repository tests establish that implemented "
        "behavior works in the tested environment. Operator evidence establishes whether external email, OAuth, "
        "TLS, a managed database, real iOS and Android hardware, and long-running deployment remain healthy. "
        "The report does not convert the first category into a claim about the second; this separation is "
        "necessary for a credible course prototype and for any later publication or deployment review.",
    )
    S.para(
        doc,
        "The resulting gate is cumulative. A passing build does not compensate for a failed data contract, and "
        "a successful local account flow does not establish managed-database recovery. Each row in the final "
        "evidence matrix therefore records both what was demonstrated and the boundary that remains, which lets "
        "a reviewer make a narrower and more reliable judgment than a single aggregate readiness claim.",
    )
    S.para(
        doc,
        "All quantitative claims in this section come from repository commands run against the reported source "
        "revision. Build output, collision and data manifests, asset checks, and performance samples are stored as "
        "reproducible artifacts rather than inferred from the interface. If a command cannot be executed in a "
        "reviewer's environment, the corresponding claim is treated as environment-specific and is not promoted "
        "to a general performance or reliability result.",
    )
    break_para = doc.add_paragraph()
    break_para.paragraph_format.page_break_before = True
    S.table(
        doc,
        {
            "caption": "Table 5. Representative verification evidence for the final application.",
            "cols": ["Area", "Evidence", "Boundary or remaining risk"],
            "widths": [1.25, 2.75, 2.10],
            "rows": [
                ("Build and data", "TypeScript production build; 27-zone data check; runtime asset check; asset validation.", "Performance warnings remain for large client chunks; hardware and network variability still matter."),
                ("Core experience", "Home-to-world state propagation, feeding, customization, map, Meadow Trail, chat, weather, fetch, photo, and reconnect smokes.", "Course prototype, not a full commercial content or live-operations system."),
                ("Multiplayer", "WebSocket primary transport; 24, 48, and 64-client tests; isolated 192-client stress run; delta and backpressure checks.", "64-client committed cap; no transparent sharding or cross-process handoff."),
                ("Accounts", "Magic-link and GitHub OAuth foundation; versioned cloud saves; conflict, export, and deletion flows.", "Email, OAuth, TLS, and managed Postgres require operator configuration."),
                ("Safety", "Permission checks, local hide/block/report, server locks, moderator queue, appeals, mute/kick/ban, revoke.", "Persistent sanctions match display names; staffing and legal policy remain external."),
                ("Accessibility", "Keyboard focus, map focus restoration, live regions, touch targets, reduced motion, quality modes, emulated device checks.", "No formal WCAG conformance claim; manual VoiceOver, TalkBack, and real-device evidence remain."),
                ("Performance", "Production-preview frame-tail gate; Sakura baseline 58.58 FPS, 18.0 ms p95, 18.3 ms p99 on the test machine.", "Single hardware baseline; three full 30-minute operator soak reports still required."),
            ],
        },
    )


def add_reflection(doc):
    S.heading1(doc, "7 Reflection")
    S.heading2(doc, "7.1 What the Process Changed")
    S.para(
        doc,
        "The most important change was not the addition of 3D or multiplayer. It was the recognition that the "
        "unit of design is the user's moment, not the pet's feature list. Early ideation made social play vivid "
        "because a shared situation makes personality observable. Testing then showed that the same social richness "
        "could become ambiguity, obligation, or excess state. The team did not discard it. We moved it behind an "
        "explicit entry and built the quiet care core first. That decision made the later world coherent: the shared "
        "space became an optional extension of a relationship rather than a replacement for it.",
    )
    S.para(
        doc,
        "The second change was recognizing that feedback and state consistency are design materials, not "
        "implementation details. Paper testing failed to show whether feeding was complete. The heuristic evaluation "
        "found friendship and diary values disagreeing. The final application answered both by animating care and "
        "using one persisted state across Home, world, field notes, cloud saves, and moderation. A reward that renders "
        "as a loss destroys trust in every later reward; a state that disappears after refresh makes continuity "
        "unbelievable.",
    )
    S.para(
        doc,
        "The third change was learning to treat scope as a communication practice. A course prototype can easily "
        "look broader than it is. The final repository uses a requirement matrix, a product audit, explicit labels, "
        "and a documented release boundary to distinguish implemented behavior from operator work. That practice "
        "improved the design. It forced the team to separate the core value - a short, caring break with optional "
        "social discovery - from attractive but unsupported claims about scale, safety, or production readiness.",
    )
    S.heading2(doc, "7.2 Strengths and Limitations")
    S.para(
        doc,
        "The final solution has four main strengths. It implements a complete emotional and functional loop rather "
        "than a collection of screens. It preserves pet identity across two genuinely different spaces. It makes "
        "social behavior observable while retaining consent, distance, exit, and moderation controls. It treats "
        "accessibility, performance, and recovery as part of the experience rather than polish after the fact. The "
        "design is also unusually well documented: the research evidence, design alternatives, evaluation findings, "
        "technical architecture, and verification commands are all traceable.",
    )
    S.para(
        doc,
        "The limitations are equally material. The sample is small, self-selected, and drawn from people already "
        "interested in virtual pets; the final application was not evaluated with a new longitudinal user study. "
        "The world is authored rather than open-ended, the residents are deterministic, and the pet's social "
        "intelligence is scripted rather than autonomous. Mobile support is automated Chromium emulation, not proof "
        "across real iOS Safari and Android Chrome. Postgres failover, external email delivery, TLS, staffing, and "
        "jurisdiction-specific retention remain operator responsibilities. The scene is visually ambitious for a "
        "course project but still below commercial asset, animation, physics, and accessibility benchmarks.",
    )
    S.heading2(doc, "7.3 Lessons Learned")
    S.para(
        doc,
        "First, a companion product needs restraint as a feature. The most valuable design decisions often removed "
        "a demand: no mandatory daily routine, no automatic private-memory recall, no unrestricted social conversation, "
        "no hidden server behavior. Second, a user-facing prototype becomes more credible when its state model is "
        "shared with its tests. The same invariants that make the diary trustworthy make the cloud save trustworthy. "
        "Third, cross-functional iteration changes the interpretation of a finding. The heuristic evaluators asked "
        "for a visible exit; the implemented solution also needed reconnect, auth, and conflict states because the "
        "same principle applies at a larger technical scale. Fourth, a team should document what it does not claim. "
        "That discipline protected the project from overstating its readiness and made the final demonstration easier "
        "to explain.",
    )


def add_future(doc):
    S.heading1(doc, "8 Future Directions")
    S.para(
        doc,
        "The next research step is a repeated, longitudinal evaluation with target users who have not seen the "
        "project. It should test whether the Home-world loop reduces the feeling of obligation after several days, "
        "whether a shared interaction creates a memory the user can correctly recall later, and whether permission "
        "and exit cues remain understandable under realistic network delay. A diary study and a controlled comparison "
        "with a single-space desktop pet would test whether the second layer adds value without raising cognitive "
        "load.",
    )
    S.para(
        doc,
        "The next product step is social depth without social pressure. Friend lists, asynchronous visit invitations, "
        "activity instances, and richer resident relationships could make the meadow more meaningful, but each "
        "addition needs a visible consent model and a clear exit. Memory should remain editable and separated by "
        "context. A pet should be able to reference a shared exploration event without revealing a private care note "
        "or conversation. The current Field Notes and Meadow Trail provide a safe substrate for testing those ideas.",
    )
    S.para(
        doc,
        "The next engineering step is to close the gap between a vertical slice and a service. That work includes "
        "replay-protected authoritative commands, dynamic-body or moving-prop server physics, binary or quantized "
        "delta encoding, priority scheduling, transparent sharding, managed database failover, real-device thermal "
        "and memory evidence, and a production moderation operation with published response times. Content scales "
        "through authored tools rather than adding procedural clutter to the existing scene. Accessibility should "
        "move from an automated slice to a manual audit with VoiceOver, TalkBack, NVDA, high contrast, zoom, and "
        "non-pointer world navigation.",
    )


def add_conclusion(doc):
    S.heading1(doc, "9 Conclusion")
    S.para(
        doc,
        "Momo began with a simple observation: people who spend their day at a computer may want a small, warm "
        "pause, but they do not want another system to maintain. Nine interviews, 246 observations, four concept "
        "directions, a paper prototype, a 26-violation heuristic evaluation, and multiple implementation iterations "
        "turned that observation into a functioning two-space product. Home makes care visible and forgiving. Sunny "
        "Meadow makes the same character socially and spatially legible without removing the user's control. The "
        "final application is not valuable because it contains many features, but because those features support a "
        "single claim: companionship can be present, expressive, and shared without becoming an obligation.",
    )
    S.para(
        doc,
        "The project also demonstrates a broader HCI lesson. A coherent final application is not the sum of prior "
        "assignments. It is the state in which research, interaction design, visual design, implementation, and "
        "evaluation hold one another accountable. Every major feature in Momo can be traced to a user tension or a "
        "design failure, and every remaining limitation is documented rather than hidden. That combination of "
        "ambition and restraint is the strongest outcome of the project.",
    )


def add_links(doc):
    S.heading1(doc, "10 Project Documentation and Reproducibility")
    S.para(
        doc,
        "The project followed a weekly human-centered design process. Assignment 1 contains the questionnaire, "
        "interview consent and summaries, affinity mapping, competitive review, concept matrix, storyboard, and "
        "concept video. Assignment 2 contains the ten sketches, paper prototype and think-aloud sessions, Figma "
        "mid-fidelity, four independent heuristic evaluations, consolidated violation workbook, high-fidelity "
        "prototype, and weekly source. The final phase added the production-oriented application, multiplayer service, "
        "accounts and cloud saves, seasonal world content, accessibility and device checks, performance budgets, "
        "moderation, and the final verification matrix. All team members participated in concept decisions, critique, "
        "and review; the earlier reports document specific assignment contributions, while the repository history "
        "records the final implementation milestones.",
    )
    S.link_para(doc, "Final application, source, and evidence", "https://github.com/Liuzexuanlzx/virtual-pet", "GitHub repository")
    S.link_para(doc, "README", "https://github.com/Liuzexuanlzx/virtual-pet/blob/main/README.md", "setup, device, context, controls, and verification")
    S.link_para(
        doc,
        "OneDrive Team Process",
        "https://cuhko365-my.sharepoint.com/:f:/g/personal/124090402_link_cuhk_edu_cn/IgA8CxNeD6h9SpC3t3DIJ7tkAb6aXCCv6GO7pB8cAS7tJos?e=Wath2G",
        "weekly team process folder",
    )
    S.heading2(doc, "10.1 Reproducibility and Review Procedure")
    S.bullets(
        doc,
        [
            "Run npm ci and npm run dev:world, then open http://127.0.0.1:3000/ to review the complete local experience with the server enabled.",
            "In Home, feed or rest the pet, save a customization, and confirm that appearance and care state are carried into the world-entry screen.",
            "Enter Sunny Meadow, open the map, set a waypoint, collect a Field Note, and inspect a nearby player or resident before using an interaction.",
            "In Settings, enable local development sign-in to inspect versioned cloud saves, conflict handling, account export, deletion, and the moderation entry point for an authorized operator.",
        ],
    )
    S.para(
        doc,
        "The deliverables are intentionally separated by purpose. The GitHub repository contains the runnable "
        "application, source code, verification scripts, requirement matrix, deployment notes, and reading guide. "
        "The OneDrive Team Process record contains the questionnaire, consent forms, interview summaries, sketches, "
        "paper prototype material, Figma evidence, violation workbook, weekly reflection, and presentation work. "
        "This report cites those artifacts at the level needed to reproduce the design decisions.",
    )
    S.para(
        doc,
        "The repository history is part of the evidence. Major changes are grouped by design phase and include "
        "the corresponding tests or acceptance notes, while the requirement matrix distinguishes complete, partial, "
        "and future work. A reviewer can therefore reproduce the current build, inspect the recorded design process, "
        "and verify that claims in the report do not rely on undocumented external services.",
    )


def _reference_entry(doc, label, text):
    p = doc.add_paragraph()
    S._para_format(
        p,
        before=0,
        after=2,
        line=10,
        first_line=-16,
        justified=False,
    )
    p.paragraph_format.left_indent = Pt(16)
    p.paragraph_format.first_line_indent = Pt(-16)
    S._set_run_fonts(p.add_run(label + " "), S.SERIF, 8)
    for part in re.split(r"(\*[^*]+\*)", text):
        if not part:
            continue
        if part.startswith("*") and part.endswith("*"):
            S._set_run_fonts(p.add_run(part[1:-1]), S.SERIF, 8, italic=True)
        else:
            _set_run_fonts_or_links(p, part)


def _set_run_fonts_or_links(paragraph, text):
    pos = 0
    for match in S.URL_RE.finditer(text):
        if match.start() > pos:
            S._set_run_fonts(paragraph.add_run(text[pos:match.start()]), S.SERIF, 8)
        S._add_hyperlink(paragraph, match.group(0), match.group(0), size_pt=8, font=S.SERIF)
        pos = match.end()
    if pos < len(text):
        S._set_run_fonts(paragraph.add_run(text[pos:]), S.SERIF, 8)


def add_references(doc):
    S.heading1(doc, "References", page_break_before=True)
    refs = [
        ("[1]", "VPet-Simulator. 2026. Steam store listing. Retrieved December 8, 2026 from https://store.steampowered.com/app/1920960/VPet/"),
        ("[2]", "Desktop Mate. 2026. Steam store listing and multi-character beta announcement. Retrieved December 8, 2026 from https://store.steampowered.com/app/3301060/Desktop_Mate/ and https://store.steampowered.com/news/app/3301060/view/491589016220601546"),
        ("[3]", "Finch. 2026. New User Guide. Retrieved December 8, 2026 from https://help.finchcare.com/hc/en-us/articles/42149821015693-New-User-Guide"),
        ("[4]", "Finch. 2026. Going on an Adventure. Retrieved December 8, 2026 from https://help.finchcare.com/hc/en-us/articles/37779979512845-Going-on-an-Adventure"),
        ("[5]", "Niantic Spatial. 2026. Saying Goodbye to the Peridot Mobile Game. Retrieved December 8, 2026 from https://playperidot.com/news/peridot-mobile-sunset"),
        ("[6]", "Peridot Help Center. 2026. Getting Started, Foraging for Food and Feeding Your Dot, and Hatch-a-Dot. Retrieved December 8, 2026 from https://nianticspatial.helpshift.com/hc/en/4-peridot/faq/707-getting-started/ and https://nianticspatial.helpshift.com/hc/en/4-peridot/faq/700-foraging-for-food-and-feeding-your-dot/ and https://nianticspatial.helpshift.com/hc/en/4-peridot/faq/705-hatch-a-dot/"),
        ("[7]", "Electronic Arts. 2026. Family Matters in The Sims 4 Growing Together Expansion Pack. Retrieved December 8, 2026 from https://www.ea.com/ea-play/news/the-sims-4-grow-together-guided-tour"),
        ("[8]", "Timothy W. Bickmore and Rosalind W. Picard. 2005. Establishing and maintaining long-term human-computer relationships. *ACM Transactions on Computer-Human Interaction* 12, 2 (June 2005), 293-327. https://doi.org/10.1145/1067860.1067867"),
        ("[9]", "Saskia Bakker, Elise van den Hoven, and Berry Eggen. 2015. Peripheral interaction: characteristics and considerations. *Personal and Ubiquitous Computing* 19, 1 (2015), 239-254. https://doi.org/10.1007/s00779-014-0775-2"),
        ("[10]", "Sebastian Deterding, Dan Dixon, Rilla Khaled, and Lennart Nacke. 2011. From game design elements to gamefulness: Defining gamification. In *Proceedings of the 15th International Academic MindTrek Conference: Envisioning Future Media Environments*. ACM, New York, NY, USA, 9-15. https://doi.org/10.1145/2181037.2181040"),
        ("[11]", "World Wide Web Consortium. 2023. Web Content Accessibility Guidelines (WCAG) 2.2. Retrieved December 8, 2026 from https://www.w3.org/TR/WCAG22/"),
        ("[12]", "Jakob Nielsen. 1994. Heuristic Evaluation. In Usability Inspection Methods, Jakob Nielsen and Robert L. Mack (Eds.). John Wiley & Sons, New York, NY, USA, 25-62."),
    ]
    for label, text in refs:
        _reference_entry(doc, label, text)


def build_docx(path: Path):
    doc, sec = S.new_document()
    doc.core_properties.title = TITLE
    doc.core_properties.author = "CSC 4130 Team 1"
    doc.core_properties.subject = "Final report for CSC 4130 Introduction to Human-Computer Interaction"
    doc.core_properties.comments = ""
    add_page_furniture(sec)
    add_title_block(doc)
    add_abstract(doc)
    add_intro(doc)
    add_needfinding(doc)
    add_ideation(doc)
    add_evolution(doc)
    add_refinement(doc)
    add_final_application(doc)
    add_reflection(doc)
    add_future(doc)
    add_conclusion(doc)
    add_links(doc)
    add_references(doc)
    doc.save(path)
    return path


def build_pdf(docx_path: Path, pdf_path: Path):
    soffice = Path("/Applications/LibreOffice.app/Contents/MacOS/soffice")
    if not soffice.exists():
        raise FileNotFoundError("LibreOffice is required to render the DOCX to PDF")
    result = subprocess.run(
        [str(soffice), "--headless", "--norestore", "--convert-to", "pdf", "--outdir", str(pdf_path.parent), str(docx_path)],
        check=True,
        capture_output=True,
        text=True,
        timeout=300,
    )
    produced = pdf_path.parent / f"{docx_path.stem}.pdf"
    if produced != pdf_path:
        produced.replace(pdf_path)
    return result.stdout.strip()


if __name__ == "__main__":
    docx_path = OUT / "undergraduate-team1-final-report.docx"
    pdf_path = OUT / "undergraduate-team1-final-report.pdf"
    build_docx(docx_path)
    build_pdf(docx_path, pdf_path)
    pages = len(PdfReader(str(pdf_path)).pages)
    words = 0
    from docx import Document
    d = Document(str(docx_path))
    words = sum(len(p.text.split()) for p in d.paragraphs)
    words += sum(len(c.text.split()) for t in d.tables for r in t.rows for c in r.cells)
    print(f"DOCX: {docx_path}")
    print(f"PDF:  {pdf_path}  pages={pages}  approximate_words={words}")

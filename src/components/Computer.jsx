import React, { useEffect, useRef, useState } from "react";

import { about, contact, experiences, funFacts, projects, skills } from "../constants";
import { eggs } from "../lib/eggs";
import { stories } from "../lib/stories";
import Meme from "./Meme";
import { DOCUMENTS } from "./PdfViewer";

const HELP = [
  ["about", "who I am"],
  ["projects", "everything I have built"],
  ["open 1", "open a project by number or name"],
  ["story distkv", "how a project works, and what broke"],
  ["work", "where I have worked"],
  ["skills", "what I use"],
  ["resume", "read it here"],
  ["contact", "how to reach me"],
  ["play", "whack-a-mole"],
  ["opening", "the clockwork map of my work"],
  ["threebody", "an unsolved problem you can throw"],
  ["clear", "empty the screen"],
  ["exit", "leave the computer"],
];
const COMMANDS = [...HELP.map(([c]) => c.split(" ")[0]), "fact", "help", "meme"];
const FIRST = ["help", "projects", "play", "resume", "exit"];

const Link = ({ href, children }) => <a href={href} target={href.startsWith("/") ? undefined : "_blank"} rel="noopener noreferrer">{children}</a>;

const findProject = (query) => {
  if (/^\d+$/.test(query)) return projects[query - 1];
  const plain = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
  return plain(query) && projects.find((p) => plain(p.name).includes(plain(query)));
};

// Nine holes, twenty seconds. Click a mole or press its number.
function Moles({ onDone }) {
  const [mole, setMole] = useState(4);
  const [score, setScore] = useState(0);
  const [left, setLeft] = useState(20);
  const latest = useRef();
  const over = left <= 0;

  const whack = (hole) => {
    if (over || hole !== mole) return;
    setScore(score + 1);
    setMole((mole + 1 + Math.floor(Math.random() * 8)) % 9);
  };
  latest.current = { whack, score, onDone };

  useEffect(() => {
    const clock = setInterval(() => setLeft((s) => s - 1), 1000);
    const key = (e) => {
      if (!/^[1-9]$/.test(e.key)) return;
      e.preventDefault();
      latest.current.whack(e.key - 1);
    };
    window.addEventListener("keydown", key);
    return () => {
      clearInterval(clock);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    if (over) return void latest.current.onDone(latest.current.score);
    const hop = setTimeout(() => setMole((m) => (m + 1 + Math.floor(Math.random() * 8)) % 9), 950);
    return () => clearTimeout(hop);
  }, [mole, over]);

  return (
    <div className="moles">
      <p>{over ? "Time!" : `${left} s left`}, score {score}</p>
      <div>
        {Array.from({ length: 9 }, (_, i) => (
          <button key={i} type="button" className={!over && i === mole ? "is-up" : ""} onPointerDown={() => whack(i)} aria-label={`Hole ${i + 1}`}>
            {!over && i === mole ? "(•ᴥ•)" : i + 1}
          </button>
        ))}
      </div>
    </div>
  );
}

// The screen of the 3D computer, once the camera has flown into it.
export default function Computer({ onClose, onOpenDocument }) {
  const dialog = useRef();
  const input = useRef();
  const end = useRef();
  const history = useRef({ list: [], at: 0 });
  const [lines, setLines] = useState([{ id: 0, out: <p>Hello. This is a small computer that knows about {contact.fullName}. Type <b>help</b>, or tap a command below.</p> }]);

  useEffect(() => {
    dialog.current.showModal();
    input.current.focus();
  }, []);
  useEffect(() => void end.current.scrollIntoView({ block: "end" }), [lines]);

  const print = (command, out) => setLines((all) => [...all, { id: all.at(-1)?.id + 1 || 1, command, out }].slice(-60));

  const run = (text) => {
    const typed = text.trim();
    if (!typed) return;
    history.current.list.push(typed);
    history.current.at = history.current.list.length;
    const [name, ...rest] = typed.toLowerCase().split(/\s+/);
    const query = rest.join(" ");
    const go = (url) => {
      print(typed, <p>Opening <Link href={url}>{url}</Link></p>);
      if (url.startsWith("/")) window.location.assign(url);
      else window.open(url, "_blank", "noopener");
    };

    const commands = {
      help: () => <dl>{HELP.map(([c, what]) => <div key={c}><dt><button type="button" onClick={() => run(c)}>{c}</button></dt><dd>{what}</dd></div>)}</dl>,
      about: () => about.text.split(/\n+/).map((p, i) => <p key={i}>{p}</p>),
      projects: () => (
        <ol>{projects.map((p) => <li key={p.name}>{p.source_code_link ? <Link href={p.source_code_link}>{p.name}</Link> : p.name} <i>{p.tags.slice(0, 3).join(", ")}</i></li>)}</ol>
      ),
      open: () => {
        const project = findProject(query);
        if (!project) return <p>No project called "{query}". Try <b>projects</b> for the list.</p>;
        if (!project.source_code_link) return <p>{project.name} is not public. {project.description}</p>;
        return go(project.source_code_link);
      },
      story: () => {
        const project = query && findProject(query);
        if (project && stories[project.name]) return go(stories[project.name]);
        return <p>There are stories for {Object.entries(stories).map(([title, url], i) => <React.Fragment key={url}>{i > 0 && ", "}<Link href={url}>{title}</Link></React.Fragment>)}.</p>;
      },
      work: () => <ul>{experiences.map((job, i) => <li key={i}>{job.title}, {job.company_name} <i>{job.date}</i></li>)}</ul>,
      skills: () => skills.map((group) => <p key={group.name}><b>{group.name}</b> {group.items.join(", ")}</p>),
      resume: () => onOpenDocument(DOCUMENTS.resume),
      contact: () => <p><Link href={`mailto:${contact.email}`}>{contact.email}</Link>, <Link href={contact.github}>GitHub</Link>, <Link href={contact.linkedin}>LinkedIn</Link></p>,
      play: () => <Moles onDone={(score) => { print("", <p>You hit {score}. {score > 24 ? "The moles have asked for a truce." : "Type play to go again."}</p>); input.current?.focus(); }} />,
      fact: () => <p>{funFacts[Math.floor(Math.random() * funFacts.length)].text}</p>,
      meme: () => eggs.find("command") || <><Meme className="meme" role="img" aria-label="A developer calmly drinks coffee while a server burns. The caption reads: all tests passed, there were no tests." /><p>You found it. There is a copy behind the About text, too.</p></>,
      opening: () => go("/opening/"),
      threebody: () => go("/three-body/"),
      clear: () => setLines([]),
      exit: onClose,
      sudo: () => <p>Nice try. This will be reported to nobody.</p>,
      ls: () => commands.projects(),
      whoami: () => <p>A visitor with good taste.</p>,
      rm: () => <p>The backups are fine. Thank you for testing them.</p>,
    };
    const command = Object.hasOwn(commands, name) && commands[name];
    if (!command) return print(typed, <p>"{name}" is not a command here. Type <b>help</b> to see what is.</p>);
    const out = command();
    if (React.isValidElement(out) || Array.isArray(out)) print(typed, out);
  };

  const key = (e) => {
    const past = history.current;
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      past.at = Math.min(past.list.length, Math.max(0, past.at + (e.key === "ArrowUp" ? -1 : 1)));
      input.current.value = past.list[past.at] ?? "";
    }
    // Tab completes a half-typed command; otherwise it moves on as usual.
    if (e.key === "Tab" && !e.shiftKey) {
      const match = e.target.value && COMMANDS.find((c) => c.startsWith(e.target.value.toLowerCase()) && c !== e.target.value);
      if (!match) return;
      e.preventDefault();
      input.current.value = match;
    }
  };

  return (
    <dialog
      ref={dialog} className="computer" aria-label="Computer"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => !e.target.closest("a, button, .moles") && !String(window.getSelection()) && input.current.focus()}
    >
      <div className="screen">
        <div aria-live="polite">
          {lines.map(({ id, command, out }) => (
            <div key={id} className="entry">
              {command && <p className="typed">&gt; {command}</p>}
              {out}
            </div>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); run(input.current.value); if (input.current) input.current.value = ""; }}>
          <label><span aria-hidden="true">&gt;</span><span className="sr-only">Command</span>
            <input ref={input} onKeyDown={key} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck="false" enterKeyHint="go" />
          </label>
        </form>
        <span ref={end} />
      </div>
      <div className="keys">{FIRST.map((c) => <button key={c} type="button" onClick={() => run(c)}>{c}</button>)}</div>
    </dialog>
  );
}

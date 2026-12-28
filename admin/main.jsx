import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";

import { images, resolveImage } from "../src/content/images";
import { sections, validateContent } from "../src/content/schema";
import "./admin.css";

const MAX_UPLOAD = 3 * 1024 * 1024;

async function api(path, method = "GET", body) {
  const response = await fetch(`/api/${path}`, {
    method,
    ...(method !== "GET" && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(data.error || `Request failed (${response.status}).`), {
      status: response.status,
    });
  }
  return data;
}

async function upload(file, kind) {
  if (file.size > MAX_UPLOAD) throw new Error("Files can be 3 MB at most.");
  const url = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });
  return api("upload", "POST", { kind, data: url.slice(url.indexOf(",") + 1) });
}

// List items get an id so React keeps each card's state when they are moved.
// The API drops it again, as it does any key the schema does not name.
let nextId = 0;
const withId = (item) => ({ ...item, _id: nextId++ });
const withIds = (content) => ({
  ...content,
  ...Object.fromEntries(sections.filter((s) => s.list).map((s) => [s.key, content[s.key].map(withId)])),
});

const emptyItem = (fields) =>
  withId(
    Object.fromEntries(
      fields.map((f) => [f.key, f.type === "lines" || f.type === "csv" ? [] : f.type === "color" ? "#383E56" : ""])
    )
  );

// Keeps what is typed as is, and hands the parsed list up.
function ListText({ field, value, onChange }) {
  const separator = field.type === "csv" ? "," : "\n";
  const [draft, setDraft] = useState(() => value.join(field.type === "csv" ? ", " : "\n"));
  return (
    <textarea
      rows={field.type === "csv" ? 3 : Math.max(4, value.length + 1)}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        onChange(e.target.value.split(separator).map((v) => v.trim()).filter(Boolean));
      }}
    />
  );
}

function MediaPicker({ kind, value, onChange, onError }) {
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState("");
  const video = kind === "video";
  const src = preview || resolveImage(value);

  const pick = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const { path } = await upload(file, kind);
      setPreview(URL.createObjectURL(file)); // The real one is live after the next deploy.
      onChange(path);
    } catch (error) {
      onError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="image-picker">
      {src && video ? <video src={src} muted loop autoPlay playsInline /> : src ? <img src={src} alt="" /> : <span className="no-image">None</span>}
      <select
        value={value}
        onChange={(e) => {
          setPreview("");
          onChange(e.target.value);
        }}
      >
        <option value="">None</option>
        {value.startsWith("/") && <option value={value}>{value.split("/").pop()}</option>}
        {!video && Object.keys(images).map((key) => <option key={key}>{key}</option>)}
      </select>
      <label className="button">
        {busy ? "Uploading…" : "Upload"}
        <input type="file" accept={video ? "video/mp4" : "image/png,image/jpeg,image/webp"} onChange={pick} disabled={busy} hidden />
      </label>
    </div>
  );
}

function Input({ field, value, onChange, onError }) {
  switch (field.type) {
    case "lines":
    case "csv":
      return <ListText field={field} value={value} onChange={onChange} />;
    case "textarea":
      return <textarea rows={4} value={value} onChange={(e) => onChange(e.target.value)} />;
    case "image":
    case "video":
      return <MediaPicker kind={field.type} value={value} onChange={onChange} onError={onError} />;
    case "color":
      return <input type="color" value={value || "#383E56"} onChange={(e) => onChange(e.target.value)} />;
    default:
      return (
        <input type={field.type === "url" ? "url" : "text"} value={value} onChange={(e) => onChange(e.target.value)} />
      );
  }
}

function Fields({ fields, value, onChange, onError }) {
  return fields.map((field) => {
    // The media picker holds a second label, so its row cannot be one itself.
    const Row = ["image", "video"].includes(field.type) ? "div" : "label";
    return (
      <Row className="field" key={field.key}>
        <span>{field.label}</span>
        <Input
          field={field}
          value={value[field.key] ?? ""}
          onChange={(v) => onChange((current) => ({ ...current, [field.key]: v }))}
          onError={onError}
        />
      </Row>
    );
  });
}

function ItemList({ section, items, onChange, onError }) {
  const full = items.length >= (section.maxItems ?? 60);
  const [openId, setOpenId] = useState(null);

  const move = (index, by) =>
    onChange((list) => {
      const next = [...list];
      [next[index], next[index + by]] = [next[index + by], next[index]];
      return next;
    });

  return (
    <>
      <button
        disabled={full}
        onClick={() => {
          const item = emptyItem(section.fields);
          onChange((list) => [item, ...list]);
          setOpenId(item._id);
        }}
      >
        + Add to top
      </button>
      {items.map((item, index) => {
        const title = item[section.itemTitle] || "Untitled";
        const open = openId === item._id;
        return (
          <div className="card" key={item._id}>
            <div className="card-head">
              <button className="card-title" aria-expanded={open} onClick={() => setOpenId(open ? null : item._id)}>
                <strong>{title}</strong>
                {section.itemSubtitle && <small>{item[section.itemSubtitle]}</small>}
              </button>
              <button aria-label={`Move ${title} up`} disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
              <button aria-label={`Move ${title} down`} disabled={index === items.length - 1} onClick={() => move(index, 1)}>↓</button>
              <button
                aria-label={`Delete ${title}`}
                onClick={() =>
                  window.confirm(`Delete "${title}"?`) && onChange((list) => list.filter((i) => i._id !== item._id))
                }
              >
                ✕
              </button>
            </div>
            {open && (
              <div className="card-body">
                <Fields
                  fields={section.fields}
                  value={item}
                  onError={onError}
                  onChange={(update) => onChange((list) => list.map((i) => (i._id === item._id ? update(i) : i)))}
                />
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

function ResumePanel({ onError, onDone }) {
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      onDone(await upload(file, "resume"));
    } catch (error) {
      onError(error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <p className="help">
        Choosing a PDF publishes it straight away. It replaces the file, not the text on the site: edit that in the
        other sections.
      </p>
      <p><a href="/resume.pdf" target="_blank" rel="noopener noreferrer">View the current resume</a></p>
      <label className="button">
        {busy ? "Uploading…" : "Replace resume (PDF)"}
        <input type="file" accept="application/pdf" onChange={pick} disabled={busy} hidden />
      </label>
    </>
  );
}

function Login({ onLogin }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("login", "POST", { password });
      await onLogin();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <form className="login" onSubmit={submit}>
      <h1>Edit site</h1>
      <label className="field">
        <span>Password</span>
        <input
          type="password"
          autoComplete="current-password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {error && <p className="notice error" role="alert">{error}</p>}
      <button className="primary" disabled={busy || !password}>{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}

function App() {
  const [status, setStatus] = useState("loading"); // loading | login | ready
  const [content, setContent] = useState(null);
  const [sha, setSha] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const [active, setActive] = useState(sections[0].key);

  const load = async () => {
    const data = await api("content");
    setContent(withIds(data.content));
    setSha(data.sha);
    setStatus("ready");
  };

  useEffect(() => {
    load().catch(() => setStatus("login"));
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const onError = (error) => {
    // An expired session goes back to the login form without losing edits.
    if (error.status === 401) setStatus("login");
    setNotice({ kind: "error", text: error.message });
  };
  const onPublished = ({ commitUrl }) =>
    setNotice({ kind: "ok", text: "Published. The site updates in a minute or two.", commitUrl });

  const change = (key) => (update) => {
    setDirty(true);
    setNotice(null);
    setContent((current) => ({
      ...current,
      [key]: typeof update === "function" ? update(current[key]) : update,
    }));
  };

  const publish = async () => {
    const { content: clean, errors } = validateContent(content);
    if (errors.length) return setNotice({ kind: "error", text: errors.join("\n") });
    setSaving(true);
    try {
      const result = await api("content", "PUT", { sha, content: clean });
      setSha(result.sha);
      setDirty(false);
      onPublished(result);
    } catch (error) {
      onError(error);
    } finally {
      setSaving(false);
    }
  };

  const signOut = async () => {
    if (dirty && !window.confirm("Sign out and lose your unpublished changes?")) return;
    try {
      await api("login", "DELETE");
      setDirty(false);
      setContent(null);
      setNotice(null);
      setStatus("login");
    } catch (error) {
      onError(error);
    }
  };

  if (status === "loading") return <p className="login">Loading…</p>;
  if (status === "login") {
    return (
      <Login
        onLogin={async () => {
          setNotice(null);
          if (content) setStatus("ready");
          else await load();
        }}
      />
    );
  }

  const section = sections.find((s) => s.key === active);
  return (
    <>
      <header>
        <h1>Edit site</h1>
        <a href="/" target="_blank" rel="noopener noreferrer">View site</a>
        <button onClick={signOut}>Sign out</button>
        <button className="primary" onClick={publish} disabled={!dirty || saving}>
          {saving ? "Publishing…" : "Publish"}
        </button>
      </header>
      {notice && (
        <p className={`notice ${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"}>
          {notice.text}{" "}
          {notice.commitUrl && <a href={notice.commitUrl} target="_blank" rel="noopener noreferrer">See the change</a>}
        </p>
      )}
      <div className="layout">
        <nav>
          {[...sections, { key: "resume", label: "Resume PDF" }].map((s) => (
            <button key={s.key} aria-current={active === s.key ? "page" : undefined} onClick={() => setActive(s.key)}>
              {s.label}
            </button>
          ))}
        </nav>
        <main key={active}>
          <h2>{section?.label ?? "Resume PDF"}</h2>
          {section?.help && <p className="help">{section.help}</p>}
          {!section ? (
            <ResumePanel onError={onError} onDone={onPublished} />
          ) : section.list ? (
            <ItemList section={section} items={content[active]} onChange={change(active)} onError={onError} />
          ) : section.fields ? (
            <Fields fields={section.fields} value={content[active]} onChange={change(active)} onError={onError} />
          ) : (
            <ListText field={section} value={content[active]} onChange={change(active)} />
          )}
        </main>
      </div>
    </>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);

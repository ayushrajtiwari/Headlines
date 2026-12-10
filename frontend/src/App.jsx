import { useCallback, useEffect, useMemo, useState } from "react";
import { adminRequest, generateDailyBriefing, hasDatabaseConfig, loadArticles, loadSources, loadStatus, restoreSession, signIn, signOut, triggerCollection } from "./services/news";
import "./App.css";
import "./Private.css";

const CATEGORIES = ["Polity and Governance", "International Relations", "Economy", "Science and Technology", "Environment and Ecology", "Geography", "History and Culture", "Internal Security", "Social Issues", "Government Schemes", "Infrastructure", "Bihar Special", "Miscellaneous"];
const INTERVALS = [[15, "15 minutes"], [30, "30 minutes"], [60, "1 hour"], [180, "3 hours"], [360, "6 hours"], [720, "12 hours"], [1440, "24 hours"]];
const relativeDate = (date) => {
  const value = new Date(date);
  if (Number.isNaN(value.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(value);
};

function App() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [articles, setArticles] = useState([]);
  const [sources, setSources] = useState([]);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("");
  const [exam, setExam] = useState("");
  const [source, setSource] = useState("");
  const [publishedFrom, setPublishedFrom] = useState("");
  const [publishedTo, setPublishedTo] = useState("");
  const [showSaved, setShowSaved] = useState(false);
  const [search, setSearch] = useState("");
  const [saved, setSaved] = useState(() => JSON.parse(localStorage.getItem("headlines:saved") || "[]"));
  const [adminOpen, setAdminOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const [briefing, setBriefing] = useState("");
  const [briefingBusy, setBriefingBusy] = useState(false);
  const [briefingError, setBriefingError] = useState("");

  const refreshStatus = useCallback(async () => {
    try { setStatus(await loadStatus()); } catch (e) { setError(e.message); }
  }, []);

  useEffect(() => {
    let active = true;
    restoreSession().then((value) => { if (active) setSession(value); }).finally(() => { if (active) setAuthLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!session) return undefined;
    let active = true;
    loadSources().then((rows) => { if (active) setSources(rows); }).catch((e) => { if (active) setError(e.message); });
    loadStatus().then((data) => { if (active) setStatus(data); }).catch(() => {});
    const clock = setInterval(() => setCurrentTime(Date.now()), 60_000);
    return () => { active = false; clearInterval(clock); };
  }, [session]);

  useEffect(() => {
    if (!session) return undefined;
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const rows = await loadArticles({ category, exam, source, query: search.trim(), publishedFrom, publishedTo, ids: showSaved && saved.length ? saved : undefined });
        if (active) { setArticles(rows); setError(""); }
      } catch (e) { if (active) setError(e.message); }
      finally { if (active) setLoading(false); }
    }, 220);
    return () => { active = false; clearTimeout(timer); };
  }, [session, category, exam, source, search, publishedFrom, publishedTo, showSaved, saved]);

  const relevantCount = useMemo(() => articles.filter((article) => (article.exam_relevance || []).some((item) => item.startsWith("UPSC"))).length, [articles]);
  const biharCount = useMemo(() => articles.filter((article) => (article.categories || []).includes("Bihar Special")).length, [articles]);
  const setCategoryFilter = (value) => { setShowSaved(false); setCategory(value); window.scrollTo({ top: 0, behavior: "smooth" }); };

  function toggleSaved(id) {
    const next = saved.includes(id) ? saved.filter((item) => item !== id) : [...saved, id];
    setSaved(next);
    localStorage.setItem("headlines:saved", JSON.stringify(next));
  }

  async function createBriefing() {
    setBriefingBusy(true); setBriefingError(""); setBriefing("");
    try {
      if (!articles.length) throw new Error("There are no headlines to brief yet. Run the news collector first.");
      setBriefing(await generateDailyBriefing(articles.slice(0, 40)));
    } catch (e) { setBriefingError(e.message); }
    finally { setBriefingBusy(false); }
  }

  if (authLoading) return <div className="auth-screen"><p>Opening your private Headlines dashboard…</p></div>;
  if (!session) return <SignIn onSignedIn={setSession} configured={hasDatabaseConfig()} />;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#top" aria-label="Headlines home">HEADLINES<span>.</span></a>
        <p className="tagline">CIVIL SERVICES INTELLIGENCE</p>
        <nav aria-label="Main navigation">
          <p className="nav-label">MENU</p>
          <button className={!category ? "nav-link active" : "nav-link"} onClick={() => setCategoryFilter("")}>▦ <span>Dashboard</span></button>
          <button className="nav-link" onClick={() => { setCategoryFilter(""); setExam(""); }}>▤ <span>Latest News</span></button>
          <p className="nav-label">SUBJECTS</p>
          {CATEGORIES.slice(0, 5).concat("Bihar Special").map((name) => <button key={name} className={category === name ? "nav-link active" : "nav-link"} onClick={() => setCategoryFilter(name)}><span className="nav-dot" /> <span>{name}</span></button>)}
          <p className="nav-label">PREPARATION</p>
          <button className={exam === "UPSC Prelims" ? "nav-link active" : "nav-link"} onClick={() => setExam(exam === "UPSC Prelims" ? "" : "UPSC Prelims")}>◉ <span>UPSC Prelims</span></button>
          <button className={exam === "UPSC Mains" ? "nav-link active" : "nav-link"} onClick={() => setExam(exam === "UPSC Mains" ? "" : "UPSC Mains")}>◉ <span>UPSC Mains</span></button>
          <button className={exam === "BPSC Prelims" ? "nav-link active" : "nav-link"} onClick={() => setExam(exam === "BPSC Prelims" ? "" : "BPSC Prelims")}>◉ <span>BPSC Prelims</span></button>
          <button className={exam === "BPSC Mains" ? "nav-link active" : "nav-link"} onClick={() => setExam(exam === "BPSC Mains" ? "" : "BPSC Mains")}>◉ <span>BPSC Mains</span></button>
          <button className={showSaved ? "nav-link active" : "nav-link"} onClick={() => { setShowSaved(!showSaved); setCategory(""); setExam(""); setSource(""); }}>♡ <span>Bookmarks</span></button>
        </nav>
        <div className="sidebar-bottom"><span className="live-dot" /> Collection monitor <button onClick={() => setAdminOpen(true)} aria-label="Open administration" title="Administration">⚙</button></div>
      </aside>

      <main id="top" className="main-content">
        <header className="topbar">
          <div><p className="top-kicker">YOUR DAILY BRIEFING</p><h1>Current Affairs Dashboard</h1><p className="top-subtitle">Important developments, explained for your examination.</p></div>
          <div className="top-actions"><span className="exam-pill">UPSC <i>+</i> BPSC</span><button className="admin-button" onClick={createBriefing} disabled={briefingBusy}>{briefingBusy ? "Preparing…" : "✦ Daily briefing"}</button><button className="admin-button" onClick={() => setAdminOpen(true)}>⚙ <span>Manage sources</span></button><button className="admin-button" onClick={async () => { await signOut(); setSession(null); setArticles([]); setSources([]); }}>Sign out</button></div>
        </header>

        {(briefingError || briefing) && <section className="briefing-card" aria-live="polite"><div className="briefing-heading"><div><p className="top-kicker">LOCAL AI · UPSC + BPSC</p><h2>Today’s study briefing</h2></div><button className="close-button" onClick={() => { setBriefing(""); setBriefingError(""); }} aria-label="Close briefing">×</button></div>{briefingError ? <p className="briefing-error">{briefingError}</p> : <><div className="briefing-copy">{briefing}</div><p className="briefing-source-note">Prepared on this computer from the headlines below. Open the source links to verify details.</p></>}</section>}

        <section className="welcome-card">
          <div className="welcome-copy"><p className="eyebrow">CIVIL SERVICES PREPARATION</p><h2>Stay informed.<br /><em>Stay ahead.</em></h2><p>Curated current affairs from trusted news sources, organized for your preparation.</p></div>
          <div className="welcome-mark" aria-hidden="true"><span>H</span><i>·</i></div>
          <div className="welcome-meta"><span><b>{status?.enabledSources ?? "—"}</b> sources active</span><span><b>{status?.intervalMinutes ?? 30}m</b> collection interval</span></div>
        </section>

        {error && <div className="notice" role="status"><span>{error}</span><button onClick={() => { setError(""); refreshStatus(); }}>Dismiss</button></div>}
        {!hasDatabaseConfig() && <div className="setup-note"><b>Connect your database to show live headlines.</b> Copy <code>frontend/.env.example</code> to <code>frontend/.env.local</code>, add your Supabase project URL and public anon key, and restart Vite.</div>}

        <section className="stats-grid" aria-label="News overview">
          <article className="stat-card"><span className="stat-icon blue">▤</span><div><p>Total headlines</p><strong>{status?.totalArticles?.toLocaleString("en-IN") ?? "—"}</strong><small>Articles collected</small></div></article>
          <article className="stat-card"><span className="stat-icon gold">◎</span><div><p>UPSC relevant</p><strong>{relevantCount}</strong><small>In current results</small></div></article>
          <article className="stat-card"><span className="stat-icon green">⌖</span><div><p>Bihar special</p><strong>{biharCount}</strong><small>In current results</small></div></article>
          <article className="stat-card"><span className="stat-icon rose">♡</span><div><p>Saved articles</p><strong>{saved.length}</strong><small>On this browser</small></div></article>
        </section>

        <section className="news-section">
          <div className="section-heading"><div><p className="top-kicker">{showSaved ? "YOUR READING LIST" : "THE LATEST"}</p><h2>{showSaved ? "Saved Headlines" : category || (exam ? `${exam} news` : "Latest Headlines")}</h2><p>{showSaved ? "Articles bookmarked on this browser" : "New developments selected for your preparation"}</p></div><div className="updated-at"><span className="live-dot" /> Last collected<br /><b>{status?.lastSuccessfulAt ? relativeDate(status.lastSuccessfulAt) : "Awaiting first run"}</b></div></div>
          <div className="filter-row">
            <div className="category-filters"><button className={!category ? "filter-chip selected" : "filter-chip"} onClick={() => setCategoryFilter("")}>All news</button>{CATEGORIES.slice(0, 6).map((name) => <button key={name} className={category === name ? "filter-chip selected" : "filter-chip"} onClick={() => setCategoryFilter(category === name ? "" : name)}>{name.replace(" and ", " & ")}</button>)}</div>
          </div>
          <div className="search-row"><label className="search-box"><span>⌕</span><input aria-label="Search headlines" placeholder="Search headlines and keywords" value={search} onChange={(e) => setSearch(e.target.value)} /></label><select aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option>{CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select><select aria-label="Filter by exam" value={exam} onChange={(e) => setExam(e.target.value)}><option value="">All exams</option>{["UPSC Prelims", "UPSC Mains", "BPSC Prelims", "BPSC Mains"].map((item) => <option key={item}>{item}</option>)}</select><select aria-label="Filter by source" value={source} onChange={(e) => setSource(e.target.value)}><option value="">All sources</option>{sources.map((item) => <option key={item.name}>{item.name}</option>)}</select><input aria-label="Published from" title="Published from" type="date" value={publishedFrom} onChange={(e) => setPublishedFrom(e.target.value)} /><input aria-label="Published to" title="Published to" type="date" value={publishedTo} onChange={(e) => setPublishedTo(e.target.value)} /></div>

          <div className="article-list" aria-live="polite">
            {loading ? <div className="empty-state"><span className="loader" /><p>Loading the latest headlines…</p></div> : articles.filter((article) => !showSaved || saved.includes(article.id)).length ? articles.filter((article) => !showSaved || saved.includes(article.id)).map((article) => <article className="article-card" key={article.id}>
              <div className="article-topline"><span className="category-tag">{article.category}</span>{currentTime - new Date(article.collected_at).getTime() < 86400000 && <span className="new-tag">NEW</span>}<span className="article-date">{relativeDate(article.published_at)}</span></div>
              <h3><a href={article.source_url} target="_blank" rel="noreferrer">{article.headline}<span aria-hidden="true"> ↗</span></a></h3>
              {article.description && <p className="article-description">{article.description}</p>}
              <div className="article-footer"><span className="source-name">{[...new Set([article.source_name, ...(article.news_article_sources || []).map((item) => item.source_name), ...articles.filter((other) => other.id !== article.id && other.story_key === article.story_key).map((other) => other.source_name)])].join(" · ")}{article.author ? ` · ${article.author}` : ""}</span><div className="article-tags">{(article.exam_relevance || []).slice(0, 2).map((item) => <span key={item}>{item}</span>)}<button onClick={() => toggleSaved(article.id)} className={saved.includes(article.id) ? "save-button saved" : "save-button"} aria-label={saved.includes(article.id) ? "Remove bookmark" : "Save article"}>{saved.includes(article.id) ? "♥ Saved" : "♡ Save"}</button></div></div>
            </article>) : <div className="empty-state"><span className="empty-icon">▤</span><h3>{hasDatabaseConfig() ? showSaved ? "No saved headlines here yet" : "No headlines match these filters" : "Your news feed is getting ready"}</h3><p>{hasDatabaseConfig() ? showSaved ? "Save an article to keep it in this browser's reading list." : "Try another subject, exam, source, date or search term." : "Connect Supabase and run the first collection to see current affairs here."}</p>{(category || exam || source || search || publishedFrom || publishedTo) && <button className="clear-button" onClick={() => { setCategory(""); setExam(""); setSource(""); setSearch(""); setPublishedFrom(""); setPublishedTo(""); }}>Clear filters</button>}</div>}
          </div>
          <div className="classification-note">Relevance and subject tags are assigned by editable keyword rules. Review important items against the original source.</div>
        </section>
        <footer className="page-footer"><span>HEADLINES · CIVIL SERVICES INTELLIGENCE</span><span>{status?.lastError ? `Last source error: ${status.lastError}` : "Sources linked to original publications"}</span></footer>
      </main>
      {adminOpen && <AdminPanel close={() => setAdminOpen(false)} onUpdated={() => { refreshStatus(); loadSources().then(setSources); }} />}
    </div>
  );
}

function AdminPanel({ close, onUpdated }) {
  const [secret, setSecret] = useState("");
  const [admin, setAdmin] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [feedUrl, setFeedUrl] = useState("");
  const [minutes, setMinutes] = useState(30);

  async function login(event) {
    event.preventDefault(); setBusy(true); setMessage("");
    try { const data = await adminRequest(secret, null, "GET"); setAdmin(data); setMinutes(data.intervalMinutes); }
    catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  }
  async function action(body) {
    setBusy(true); setMessage("");
    try { const result = await adminRequest(secret, body); setMessage(result.message || "Saved."); const data = await adminRequest(secret, null, "GET"); setAdmin(data); onUpdated(); }
    catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  }
  async function runNow() {
    setBusy(true); setMessage("Collection in progress…");
    try { const result = await triggerCollection(secret); setMessage(result.skipped ? result.reason : `Run finished: ${result.collected} new articles, ${result.errors} source errors.`); const data = await adminRequest(secret, null, "GET"); setAdmin(data); onUpdated(); }
    catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  }

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}><section className="admin-panel" role="dialog" aria-modal="true" aria-labelledby="admin-title">
    <div className="admin-heading"><div><p className="top-kicker">CONTROL ROOM</p><h2 id="admin-title">Collection settings</h2></div><button className="close-button" onClick={close} aria-label="Close">×</button></div>
    {!admin ? <form className="admin-login" onSubmit={login}><p>Enter the server-side admin secret to manage sources and trigger a run. It is kept in memory only and cleared when you close this panel.</p><label>Admin secret<input type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} required /></label><button className="primary-button" disabled={busy}>{busy ? "Checking…" : "Open controls"}</button></form> : <>
      <div className="admin-actions"><label>Collection interval<select value={minutes} onChange={(e) => { const value = Number(e.target.value); setMinutes(value); action({ action: "setInterval", minutes: value }); }}>{INTERVALS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><button className="primary-button" disabled={busy} onClick={runNow}>▶ Run collection now</button></div>
      <form className="add-source" onSubmit={(e) => { e.preventDefault(); action({ action: "addSource", name, feedUrl }); setName(""); setFeedUrl(""); }}><h3>Add an RSS or Atom feed</h3><input aria-label="Source name" placeholder="Source name" value={name} onChange={(e) => setName(e.target.value)} required /><input aria-label="Feed URL" type="url" placeholder="https://example.gov.in/feed.xml" value={feedUrl} onChange={(e) => setFeedUrl(e.target.value)} required /><button disabled={busy}>Add source</button></form>
      <div className="source-list"><h3>Configured sources <span>{admin.sources?.length || 0}</span></h3>{(admin.sources || []).map((item) => <div className="source-row" key={item.id}><div><b>{item.name}</b><small>{item.feed_url}</small></div><button className={item.enabled ? "toggle enabled" : "toggle"} disabled={busy} onClick={() => action({ action: "toggleSource", id: item.id, enabled: !item.enabled })}>{item.enabled ? "Enabled" : "Disabled"}</button></div>)}</div>
      <div className="log-list"><h3>Recent collection runs</h3>{(admin.logs || []).slice(0, 12).map((log) => <div className="log-row" key={log.id}><span className={log.status === "success" ? "log-status success" : log.status === "error" ? "log-status failed" : "log-status"}>{log.status}</span><span>{relativeDate(log.started_at)}</span><span>{log.articles_added || 0} added</span>{log.error_message && <small>{log.error_message}</small>}</div>)}</div>
    </>}
    {message && <p className="admin-message" role="status">{message}</p>}
  </section></div>;
}

function SignIn({ onSignedIn, configured }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault(); setBusy(true); setMessage("");
    try { onSignedIn(await signIn(email, password)); }
    catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  return <main className="auth-screen"><form className="auth-card" onSubmit={submit}><a className="brand auth-brand" href="#top">HEADLINES<span>.</span></a><p className="top-kicker">PRIVATE STUDY DASHBOARD</p><h1>Sign in</h1><p className="auth-description">This dashboard is for your personal use. Sign in with the account you created in Supabase.</p>{!configured && <p className="briefing-error">Set the Supabase URL and public key in <code>frontend/.env.local</code>, then restart Vite.</p>}<label>Email<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label><button className="primary-button" disabled={busy || !configured}>{busy ? "Signing in…" : "Sign in"}</button>{message && <p className="briefing-error" role="alert">{message}</p>}<small>Account creation is disabled in this app. Create your one personal user in Supabase first.</small></form></main>;
}

export default App;

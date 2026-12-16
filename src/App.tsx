import { Component, lazy, type ReactNode, Suspense, useEffect, useRef, useState } from "react";
import { Link, Route, Switch, useLocation, useRoute } from "wouter";
import { DataProvider } from "./data";
import { PortfolioPage } from "./PortfolioPage";
import { ZipPage } from "./ZipPage";

const FiresPage = lazy(() => import("./FiresPage"));
const EvidencePage = lazy(() => import("./EvidencePage"));

function NavLink({ href, children }: { href: string; children: ReactNode }) {
  const [active] = useRoute(href);
  return <Link href={href} aria-current={active ? "page" : undefined}>{children}</Link>;
}

function ZipLookup() {
  const [, go] = useLocation();
  const [zip, setZip] = useState("");
  const [error, setError] = useState(false);
  return (
    <form className="lookup" role="search" onSubmit={(e) => {
      e.preventDefault();
      const code = zip.trim();
      setError(!/^\d{5}$/.test(code));
      if (!/^\d{5}$/.test(code)) return;
      setZip("");
      go(`/zip/${code}`);
    }}>
      <label htmlFor="lookup-zip">Look up a ZIP code</label>
      <input id="lookup-zip" inputMode="numeric" autoComplete="off" maxLength={10} placeholder="95969" value={zip}
        aria-invalid={error} aria-describedby={error ? "lookup-error" : undefined}
        onChange={(e) => { setZip(e.target.value); setError(false); }} />
      <button type="submit">Open</button>
      {error && <span id="lookup-error" role="alert">Enter five digits.</span>}
    </form>
  );
}

const TITLES: Record<string, string> = { "/": "Portfolio check", "/fires": "Live fires", "/evidence": "Evidence and decisions" };

/** After each page change, update the title, scroll to the top, and move focus to the page for screen readers. */
function PageChange() {
  const [path] = useLocation();
  const last = useRef(path);
  useEffect(() => {
    const zip = /^\/zip\/(\d{5})$/.exec(path)?.[1];
    document.title = `${zip ?? TITLES[path] ?? "Page not found"} | FireRisk Intel`;
    if (last.current === path) return;
    last.current = path;
    document.getElementById("main")?.focus({ preventScroll: true });
    if (!window.location.hash) window.scrollTo(0, 0);
  }, [path]);
  return null;
}

/** Shows a message if a page breaks, so a visitor never gets a blank screen. A new address tries again. */
class PageGuard extends Component<{ path: string; children: ReactNode }, { brokenAt: string | null }> {
  state = { brokenAt: null as string | null };
  componentDidCatch() {
    this.setState({ brokenAt: this.props.path });
  }
  static getDerivedStateFromError() {
    return { brokenAt: "" };
  }
  componentDidUpdate(before: { path: string }) {
    if (before.path !== this.props.path && this.state.brokenAt !== null) this.setState({ brokenAt: null });
  }
  render() {
    if (this.state.brokenAt === null) return this.props.children;
    return <div className="page"><h1>This page ran into a problem</h1><p>Reload it, or <Link href="/">go to the portfolio check</Link>.</p></div>;
  }
}

export function App() {
  const [path] = useLocation();
  return (
    <>
      <a className="skip" href="#main">Skip to the page</a>
      <header className="top">
        <Link href="/" className="mark">FireRisk Intel</Link>
        <nav aria-label="Pages">
          <NavLink href="/">Portfolio check</NavLink>
          <NavLink href="/fires">Live fires</NavLink>
          <NavLink href="/evidence">Evidence</NavLink>
        </nav>
        <ZipLookup />
      </header>
      <PageChange />
      <main id="main" tabIndex={-1}>
      <PageGuard path={path}>
      <DataProvider>
        <Suspense fallback={<div className="page" aria-busy="true"><p className="quiet">Loading…</p></div>}>
          <Switch>
            <Route path="/"><PortfolioPage /></Route>
            <Route path="/zip/:zip">{(p) => <ZipPage key={p.zip} zip={p.zip} />}</Route>
            <Route path="/fires"><FiresPage /></Route>
            <Route path="/evidence"><EvidencePage /></Route>
            <Route>
              <div className="page">
                <h1>There is no page at this address</h1>
                <p><Link href="/">Go to the portfolio check</Link></p>
              </div>
            </Route>
          </Switch>
        </Suspense>
      </DataProvider>
      </PageGuard>
      </main>
      <footer className="foot">
        <p>A screening tool built on public data. It isn't a rating tool, and it doesn't predict whether a house will burn.</p>
        <p>Version 2 is solo work by Corbett Austin, built with AI tools. Version 1 was a five-person class project in May 2026.</p>
      </footer>
    </>
  );
}

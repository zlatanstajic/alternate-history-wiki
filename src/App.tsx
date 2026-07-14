import { useEffect, useState } from 'react';
import { Home } from './pages/Home';
import { Timelines } from './pages/Timelines';
import { Timeline } from './pages/Timeline';
import { People } from './pages/People';
import { Person } from './pages/Person';
import { routeSeg, Lang } from './i18n/strings';

type Route =
  | { route: 'home'; slug: null }
  | { route: 'timelines'; slug: null }
  | { route: 'timeline'; slug: string }
  | { route: 'people'; slug: null }
  | { route: 'person'; slug: string };

// All localized segment values across languages, so the parser recognizes both
// EN (/timelines/, /people/) and SR (/hronologije/, /osobe/) URLs.
const langs = Object.keys(routeSeg) as Lang[];
const timelinesSegs = new Set(langs.map((l) => routeSeg[l].timelines));
const peopleSegs = new Set(langs.map((l) => routeSeg[l].people));

function routeFromPath(pathname: string): Route {
  const parts = pathname.split('/').filter(Boolean).slice(-2);
  const peopleIdx = parts.findIndex((p) => peopleSegs.has(p));
  if (peopleIdx !== -1) {
    const rest = parts.slice(peopleIdx + 1).filter(Boolean);
    if (rest.length === 0) return { route: 'people', slug: null };
    return { route: 'person', slug: rest[0] };
  }
  const timelinesIdx = parts.findIndex((p) => timelinesSegs.has(p));
  if (timelinesIdx === -1) return { route: 'home', slug: null };
  const rest = parts.slice(timelinesIdx + 1).filter(Boolean);
  if (rest.length === 0) return { route: 'timelines', slug: null };
  return { route: 'timeline', slug: rest[0] };
}

export default function App() {
  const [{ route, slug: timelineSlug }, setRouteState] = useState<Route>(() =>
    typeof window === 'undefined'
      ? { route: 'home', slug: null }
      : routeFromPath(window.location.pathname)
  );
  useEffect(() => {
    const onPop = () => setRouteState(routeFromPath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  if (route === 'home') {
    return <Home />;
  } else if (route === 'timelines') {
    return <Timelines />;
  } else if (route === 'timeline' && timelineSlug) {
    return <Timeline />;
  } else if (route === 'people') {
    return <People />;
  } else if (route === 'person' && timelineSlug) {
    return <Person />;
  }

  return <div>Page not found</div>;
}

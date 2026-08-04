import { useEffect, useState } from 'react';
import { Home } from './pages/Home';
import { Timelines } from './pages/Timelines';
import { Timeline } from './pages/Timeline';
import { People } from './pages/People';
import { Person } from './pages/Person';
import { Tags } from './pages/Tags';
import { Tag } from './pages/Tag';
import { routeSeg, Lang } from './i18n/strings';

type Route =
  | { route: 'home'; slug: null }
  | { route: 'timelines'; slug: null }
  | { route: 'timeline'; slug: string }
  | { route: 'people'; slug: null }
  | { route: 'person'; slug: string }
  | { route: 'tags'; slug: null }
  | { route: 'tag'; slug: string };

// All localized segment values across languages, so the parser recognizes both
// EN (/timelines/, /people/) and SR (/hronologije/, /osobe/) URLs.
const langs = Object.keys(routeSeg) as Lang[];
const timelinesSegs = new Set(langs.map((l) => routeSeg[l].timelines));
const peopleSegs = new Set(langs.map((l) => routeSeg[l].people));
const tagsSegs = new Set(langs.map((l) => routeSeg[l].tags));

function routeFromPath(pathname: string): Route {
  // Three trailing segments, because a sub-category tag detail route is two deep
  // below the tags segment (/tags/sports/formula-1/); the other routes are one.
  const parts = pathname.split('/').filter(Boolean).slice(-3);
  const tagsIdx = parts.findIndex((p) => tagsSegs.has(p));
  if (tagsIdx !== -1) {
    const rest = parts.slice(tagsIdx + 1).filter(Boolean);
    if (rest.length === 0) return { route: 'tags', slug: null };
    // The leaf segment identifies the tag; a parent prefix may precede it.
    return { route: 'tag', slug: rest[rest.length - 1] };
  }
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
  } else if (route === 'tags') {
    return <Tags />;
  } else if (route === 'tag' && timelineSlug) {
    return <Tag />;
  }

  return <div>Page not found</div>;
}

# Network Topology Map

An interactive map of a campus network: firewall, core and distribution switches, server-access switches and servers,
a GPON OLT, and the access switches in each building, with every cable drawn like real cable management.

This repository is a **standalone demo running on sample data**. It comes from a network monitoring portal I built and
run at work, where the same map is fed live by SNMP, LLDP, a UniFi controller and the servers' management controllers.
The names and addresses in this demo are invented.

![Network topology map](docs/screenshot.png)

## What it does

- **Lays itself out from the inventory.** Switches sit in columns by role (server access, core, access) and the
  cables are routed in trays between them, with the core pair's LAG drawn as a bracket.
- **Follows the live uplinks.** Where a live source reports what a switch is plugged into (LLDP, a controller, or a
  MAC table), that placement wins over the hand-entered one. Cascaded switches hang beside their parent.
- **Traces a path.** Hover any switch to light its route up to the core, with the port numbers at each hop.
- **Shows load.** Uplinks turn orange when the busier direction passes 50% of the link speed, and red past 80%.
- **Finds things.** "Where is it connected?" searches switches, servers, access points and clients, then shows where
  each one is plugged in.
- **Filters problems.** *Problems only* keeps the switches that are down or warning (hot, or an AP offline) and their
  path to the core.
- **Exports.** Save the map as a PNG, or print it / save it as a PDF, exactly as shown on screen.
- Dark and light themes, plus a details drawer for every card.

## Run it

Needs [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # production build in dist/
```

## Live demo on GitHub Pages

The workflow in `.github/workflows/pages.yml` builds and publishes the demo on every push to `main`. One-time setup:
in the repository, go to **Settings → Pages → Source** and choose **GitHub Actions**. The site then appears at
`https://<your-user>.github.io/<repo-name>/`.

## How it is built

React 19 + TypeScript + Vite. The map is HTML cards placed with CSS grid. An SVG layer on top measures the cards and
draws the cables (`topologyDraw.ts`: right angles with rounded corners, each core switch on its own lane).

| File | What it is |
| --- | --- |
| `src/components/Topology.tsx` | The map: columns, cable routing, path tracing, filters, export |
| `src/components/TopologySearch.tsx` | "Where is it connected?" search |
| `src/networkView.ts` | Merges the inventory with live uplinks (and guards against loops) |
| `src/liveStore.ts` | One shared poll of the live data for every component |
| `src/demo/network.ts` | **The sample network.** Edit it to draw your own |
| `src/demo/live.ts` | Simulated live data: status, temperatures, link loads, LLDP links, APs |
| `src/api.ts` | Answers the map's API requests from the demo data |

### Connecting real data

The map only reads four endpoints: `/api/live`, `/api/live/search`, `/api/servers/live` and `/api/pbx/summary`. Their
shapes are the TypeScript types in `liveStore.ts`, `TopologySearch.tsx`, `serverIlo.ts` and `pabx.ts`. To use a real
backend, change `answer()` in `src/api.ts` to `fetch()` those paths, and load the inventory in `deviceStore.ts`.

## Licence

[MIT](LICENSE): free to use, change and share, including in your own projects, as long as the copyright notice
stays with the code.

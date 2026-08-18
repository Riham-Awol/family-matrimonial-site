import http from "k6/http";
import { check, sleep } from "k6";
import { Trend } from "k6/metrics";

const BASE = __ENV.BASE_URL || "http://127.0.0.1:4500";
const profilesLatency = new Trend("profiles_latency", true);

export const options = {
  scenarios: {
    browse: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "10s", target: 20 },  // ramp up to 20 concurrent users
        { duration: "20s", target: 20 },  // hold
        { duration: "5s", target: 0 },    // ramp down
      ],
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],          // <1% errors
    http_req_duration: ["p(95)<500"],        // 95% of requests under 500ms
    profiles_latency: ["p(95)<500"],
  },
};

export default function () {
  // Health check
  const h = http.get(`${BASE}/api/health`);
  check(h, { "health 200": (r) => r.status === 200 });

  // Guest browse (the hottest read path)
  const p = http.get(`${BASE}/api/profiles`);
  profilesLatency.add(p.timings.duration);
  check(p, {
    "profiles 200": (r) => r.status === 200,
    "profiles has array": (r) => { try { return Array.isArray(r.json("profiles")); } catch (e) { return false; } },
  });

  // Filtered browse
  const f = http.get(`${BASE}/api/profiles?ageMin=25&ageMax=35&verified=true`);
  check(f, { "filtered 200": (r) => r.status === 200 });

  sleep(1);
}

import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { execSync } from "child_process";
import { existsSync, unlinkSync, writeFileSync } from "fs";
import { join } from "path";

const CLI_PATH = join(import.meta.dir, "..", "src", "index.ts");
const REGISTRY_DB = "test-registry.json";

function runCLI(args: string) {
  try {
    const output = execSync(`bun run ${CLI_PATH} ${args}`, { encoding: "utf-8", env: { ...process.env, NODE_ENV: "test" } });
    return output;
  } catch (e: any) {
    return e.stdout + e.stderr;
  }
}

describe("agent-intent-registry CLI", () => {
  beforeAll(() => {
    if (existsSync(REGISTRY_DB)) unlinkSync(REGISTRY_DB);
    // Point the CLI to use a test database if we had an env var, 
    // but here we'll just rely on the default and clean up.
  });

  afterAll(() => {
    if (existsSync("registry-state.json")) unlinkSync("registry-state.json");
  });

  test("should show help", () => {
    const out = runCLI("--help");
    expect(out).toContain("Usage: agent-intent-registry");
    expect(out).toContain("register");
    expect(out).toContain("search");
  });

  test("should register an agent", () => {
    const intents = JSON.stringify([{
      name: "weather_query",
      description: "Get current weather for a city",
      keywords: ["weather", "forecast", "temperature"]
    }]);
    
    const out = runCLI(`register --id agent-001 --name "WeatherBot" --endpoint "http://localhost:8080" --capabilities "weather,api" --intents '${intents}'`);
    expect(out).toContain("Agent registered: WeatherBot (agent-001)");
  });

  test("should list registered agents", () => {
    const out = runCLI("list");
    expect(out).toContain("WeatherBot");
    expect(out).toContain("agent-001");
  });

  test("should find agent by intent", () => {
    const out = runCLI("search --intent weather");
    expect(out).toContain("Found 1 matching agent(s)");
    expect(out).toContain("WeatherBot");
  });

  test("should find agent by keywords", () => {
    const out = runCLI("search --keywords forecast");
    expect(out).toContain("WeatherBot");
  });

  test("should find agent by capabilities", () => {
    const out = runCLI("search --capabilities api");
    expect(out).toContain("WeatherBot");
  });

  test("should update heartbeat", () => {
    const out = runCLI("heartbeat agent-001");
    expect(out).toContain("Heartbeat received for agent-001");
  });

  test("should show stats", () => {
    const out = runCLI("stats");
    expect(out).toContain("Total Agents:   1");
    expect(out).toContain("Active:         1");
  });

  test("should handle search with no matches", () => {
    const out = runCLI("search --intent non-existent");
    expect(out).toContain("No matching agents found.");
  });

  test("should handle malformed intents JSON", () => {
    const out = runCLI(`register --id bad-agent --name "BadBot" --endpoint "http://bad" --intents 'invalid-json'`);
    expect(out).toContain("Error:");
  });
});

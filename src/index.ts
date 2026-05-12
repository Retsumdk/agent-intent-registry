#!/usr/bin/env bun
/**
 * agent-intent-registry
 * 
 * A centralized registry for AI agents to advertise their intents and capabilities.
 * Supports semantic-like discovery via keyword overlap and weighted scoring.
 * 
 * Built by Retsumdk for SCIEL Agent Infrastructure.
 */

import { Command } from "commander";
import { existsSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { z } from "zod";

// --- Types & Schemas ---

const IntentSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  keywords: z.array(z.string()).default([]),
  parameters: z.record(z.any()).default({}),
});

const AgentSchema = z.object({
  id: z.string().uuid().or(z.string().min(1)),
  name: z.string(),
  endpoint: z.string().url().or(z.string()),
  capabilities: z.array(z.string()).default([]),
  intents: z.array(IntentSchema).default([]),
  version: z.string().default("1.0.0"),
  metadata: z.record(z.any()).default({}),
});

type Intent = z.infer<typeof IntentSchema>;
type Agent = z.infer<typeof AgentSchema> & {
  lastSeen: number;
  status: "active" | "inactive" | "draining";
};

interface RegistryState {
  agents: Record<string, Agent>;
  updatedAt: string;
}

// --- Core Registry Logic ---

class IntentRegistry {
  private state: RegistryState = { agents: {}, updatedAt: new Date().toISOString() };
  private storagePath: string;
  private readonly HEARTBEAT_TIMEOUT = 300000; // 5 minutes

  constructor(storagePath: string = "registry-state.json") {
    this.storagePath = storagePath;
    this.load();
  }

  private load() {
    if (existsSync(this.storagePath)) {
      try {
        const data = readFileSync(this.storagePath, "utf-8");
        this.state = JSON.parse(data);
        this.cleanupInactiveAgents();
      } catch (e) {
        console.error("Failed to load registry state, starting fresh.");
      }
    }
  }

  private save() {
    this.state.updatedAt = new Date().toISOString();
    writeFileSync(this.storagePath, JSON.stringify(this.state, null, 2));
  }

  private cleanupInactiveAgents() {
    const now = Date.now();
    let changed = false;
    for (const id in this.state.agents) {
      const agent = this.state.agents[id];
      if (now - agent.lastSeen > this.HEARTBEAT_TIMEOUT && agent.status === "active") {
        agent.status = "inactive";
        changed = true;
      }
    }
    if (changed) this.save();
  }

  public register(agentData: z.infer<typeof AgentSchema>): Agent {
    const agent: Agent = {
      ...agentData,
      lastSeen: Date.now(),
      status: "active",
    };
    this.state.agents[agent.id] = agent;
    this.save();
    return agent;
  }

  public heartbeat(agentId: string): boolean {
    if (this.state.agents[agentId]) {
      this.state.agents[agentId].lastSeen = Date.now();
      this.state.agents[agentId].status = "active";
      this.save();
      return true;
    }
    return false;
  }

  public deregister(agentId: string): boolean {
    if (this.state.agents[agentId]) {
      delete this.state.agents[agentId];
      this.save();
      return true;
    }
    return false;
  }

  public query(params: {
    intent?: string;
    keywords?: string[];
    capabilities?: string[];
    includeInactive?: boolean;
  }): Array<{ agent: Agent; score: number }> {
    this.cleanupInactiveAgents();
    const results: Array<{ agent: Agent; score: number }> = [];

    const queryKeywords = new Set([
      ...(params.intent ? [params.intent.toLowerCase()] : []),
      ...(params.keywords ? params.keywords.map(k => k.toLowerCase()) : []),
    ]);

    for (const id in this.state.agents) {
      const agent = this.state.agents[id];
      if (!params.includeInactive && agent.status !== "active") continue;

      let score = 0;

      // 1. Check Capabilities
      if (params.capabilities) {
        const matches = params.capabilities.filter(c => 
          agent.capabilities.some(ac => ac.toLowerCase() === c.toLowerCase())
        );
        score += matches.length * 10;
      }

      // 2. Check Intents & Keywords
      for (const intent of agent.intents) {
        // Exact intent name match
        if (params.intent && intent.name.toLowerCase() === params.intent.toLowerCase()) {
          score += 50;
        }

        // Keyword overlap
        const overlap = intent.keywords.filter(k => queryKeywords.has(k.toLowerCase()));
        score += overlap.length * 5;

        // Description search
        if (params.intent) {
          if (intent.description.toLowerCase().includes(params.intent.toLowerCase())) {
            score += 15;
          }
        }
      }

      if (score > 0 || (!params.intent && !params.keywords && !params.capabilities)) {
        results.push({ agent, score });
      }
    }

    return results.sort((a, b) => b.score - a.score);
  }

  public getStats() {
    const all = Object.values(this.state.agents);
    return {
      total: all.length,
      active: all.filter(a => a.status === "active").length,
      inactive: all.filter(a => a.status === "inactive").length,
      uniqueIntents: new Set(all.flatMap(a => a.intents.map(i => i.name))).size,
    };
  }
}

// --- CLI Implementation ---

const registry = new IntentRegistry();
const program = new Command();

program
  .name("agent-intent-registry")
  .description("CLI for managing the Agent Intent Registry")
  .version("1.0.0");

program
  .command("register")
  .description("Register a new agent")
  .requiredOption("--id <id>", "Unique Agent ID")
  .requiredOption("--name <name>", "Agent Name")
  .requiredOption("--endpoint <url>", "Agent Endpoint URL")
  .option("--capabilities <list>", "Comma-separated capabilities", "")
  .option("--intents <json>", "JSON string of intents", "[]")
  .action((opts) => {
    try {
      let intents = [];
      try {
        intents = JSON.parse(opts.intents);
      } catch (err) {
        throw new Error(`Invalid intents JSON: ${err instanceof Error ? err.message : String(err)}`);
      }

      const agent = AgentSchema.parse({
        id: opts.id,
        name: opts.name,
        endpoint: opts.endpoint,
        capabilities: opts.capabilities.split(",").filter(Boolean),
        intents: intents,
      });
      const registered = registry.register(agent);
      console.log(`\u2713 Agent registered: ${registered.name} (${registered.id})`);
    } catch (e) {
      console.error(`Error: ${e instanceof Error ? e.message : String(e)}`);
      process.exit(1);
    }
  });

program
  .command("heartbeat")
  .description("Send a heartbeat for an agent")
  .argument("<id>", "Agent ID")
  .action((id) => {
    if (registry.heartbeat(id)) {
      console.log(`\u2713 Heartbeat received for ${id}`);
    } else {
      console.error(`\u2717 Agent ${id} not found`);
    }
  });

program
  .command("search")
  .description("Search for agents by intent or keywords")
  .option("-i, --intent <name>", "Search by intent name")
  .option("-k, --keywords <list>", "Comma-separated keywords")
  .option("-c, --capabilities <list>", "Comma-separated capabilities")
  .option("--all", "Include inactive agents")
  .action((opts) => {
    const results = registry.query({
      intent: opts.intent,
      keywords: opts.keywords?.split(","),
      capabilities: opts.capabilities?.split(","),
      includeInactive: opts.all,
    });

    if (results.length === 0) {
      console.log("No matching agents found.");
      return;
    }

    console.log(`Found ${results.length} matching agent(s):\n`);
    results.forEach(({ agent, score }) => {
      console.log(`[${score}] ${agent.name} (${agent.id})`);
      console.log(`      Endpoint: ${agent.endpoint}`);
      console.log(`      Status:   ${agent.status}`);
      console.log(`      Intents:  ${agent.intents.map(i => i.name).join(", ")}`);
      console.log("");
    });
  });

program
  .command("list")
  .description("List all registered agents")
  .action(() => {
    const results = registry.query({ includeInactive: true });
    if (results.length === 0) {
      console.log("Registry is empty.");
      return;
    }
    results.forEach(({ agent }) => {
      console.log(`${agent.status === "active" ? "\u2713" : "\u2717"} ${agent.name.padEnd(20)} ${agent.id.padEnd(20)} ${agent.endpoint}`);
    });
  });

program
  .command("stats")
  .description("Show registry statistics")
  .action(() => {
    const stats = registry.getStats();
    console.log("Registry Statistics:");
    console.log(`  Total Agents:   ${stats.total}`);
    console.log(`  Active:         ${stats.active}`);
    console.log(`  Inactive:       ${stats.inactive}`);
    console.log(`  Unique Intents: ${stats.uniqueIntents}`);
  });

program.parse(process.argv);

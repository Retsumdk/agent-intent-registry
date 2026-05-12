# Agent Intent Registry

A centralized registry for AI agents to advertise their intents and capabilities, allowing for discovery and semantic-like matching in multi-agent ecosystems.

## Mission

Build the discovery layer for the autonomous agent web. Agents should be able to find and collaborate with each other based on what they *intend* to do, not just their fixed endpoints.

## Features

- **Dynamic Registration**: Agents can register their metadata, capabilities, and specific intents.
- **Intent Advertising**: Robust schema for defining what an agent can do, including keywords and parameters.
- **Semantic Discovery**: Query agents using natural language keywords and intent names with weighted scoring.
- **Health Monitoring**: Heartbeat-based tracking to ensure high availability of registered services.
- **CLI First**: Full management capability via a powerful CLI tool.

## Installation

```bash
git clone https://github.com/Retsumdk/agent-intent-registry.git
cd agent-intent-registry
bun install
```

## Usage

### Starting the Registry
The registry persists state to `registry-state.json` by default.

### Registering an Agent
```bash
bun src/index.ts register \
  --id "weather-bot-1" \
  --name "WeatherBot" \
  --endpoint "https://api.weather.com/agent" \
  --capabilities "weather,api,forecast" \
  --intents '[{"name": "get_weather", "description": "Get current weather", "keywords": ["temp", "rain"]}]'
```

### Searching for Intents
```bash
bun src/index.ts search --intent "weather" --keywords "rain"
```

### Sending Heartbeats
```bash
bun src/index.ts heartbeat "weather-bot-1"
```

### Viewing Stats
```bash
bun src/index.ts stats
```

## Architecture

The registry uses a weighted scoring algorithm for discovery:
- **Intent Name Match**: 50 points (highest priority)
- **Capability Match**: 10 points per matching capability
- **Keyword Overlap**: 5 points per matching keyword
- **Description Search**: 15 points if keywords are found in the description

Agents are marked as `inactive` automatically if a heartbeat is not received within 5 minutes.

## Quality Standards

- 100% Type Safe (TypeScript + Zod)
- Persistent local storage
- Comprehensive error handling
- Zero external database dependencies (standalone)

## License

MIT License

---

Built by [Retsumdk](https://github.com/Retsumdk) for the SCIEL Agent Infrastructure.

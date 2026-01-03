import { REST, Routes } from "discord.js"
import { readdirSync } from "fs"
import { fileURLToPath } from "url"
import { dirname, join } from "path"
import config from "./config.js"

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

// Fail fast with a clear message when required env vars are missing
if (!config.token || config.token === "your_bot_token_here") {
  console.error('Missing Discord token: set DISCORD_TOKEN in .env or environment')
  process.exit(1)
}

if (!config.clientId || !config.guildId) {
  console.error('Missing CLIENT_ID or GUILD_ID: set them in .env or environment')
  process.exit(1)
}

const commands = []
const commandsPath = join(__dirname, "commands")
const commandFiles = readdirSync(commandsPath).filter((file) => file.endsWith(".js"))

for (const file of commandFiles) {
  const command = await import(`./commands/${file}`)
  commands.push(command.default.data.toJSON())
}

const rest = new REST({ version: "10" }).setToken(config.token)

try {
  console.log(`Started refreshing ${commands.length} application (/) commands.`)

  const data = await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), {
    body: commands,
  })

  console.log(`Successfully reloaded ${data.length} application (/) commands.`)
} catch (error) {
  console.error(error)
}

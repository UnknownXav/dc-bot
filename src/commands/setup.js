import { SlashCommandBuilder, PermissionFlagsBits, ChannelType } from "discord.js"
import { guildConfigModel } from "../database/models/guildConfig.js"

export default {
  data: new SlashCommandBuilder()
    .setName("setup")
    .setDescription("Configure guild-specific settings for this bot")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((opt) =>
      opt
        .setName("ticket_category")
        .setDescription("Category to create ticket channels under")
        .addChannelTypes(ChannelType.GuildCategory)
        .setRequired(false),
    )
    .addChannelOption((opt) =>
      opt
        .setName("log_channel")
        .setDescription("Channel to send ticket/log messages to")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false),
    ),

  async execute(interaction) {
    const guildId = interaction.guildId
    if (!guildId) {
      return interaction.reply({ content: "This command must be run in a guild.", ephemeral: true })
    }

    const category = interaction.options.getChannel("ticket_category")
    const logChannel = interaction.options.getChannel("log_channel")

    if (!category && !logChannel) {
      return interaction.reply({ content: "Provide at least one option to set.", ephemeral: true })
    }

    try {
      if (category) {
        guildConfigModel.set(guildId, "ticket_category_id", category.id)
      }
      if (logChannel) {
        guildConfigModel.set(guildId, "ticket_log_channel_id", logChannel.id)
      }

      await interaction.reply({ content: "Guild configuration updated.", ephemeral: true })
    } catch (err) {
      console.error("Failed to update guild config:", err)
      await interaction.reply({ content: "Failed to save configuration.", ephemeral: true })
    }
  },
}

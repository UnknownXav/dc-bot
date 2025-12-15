import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
} from "discord.js"

export default {
  data: new SlashCommandBuilder()
    .setName("queue-admin")
    .setDescription("Admin controls for queue management")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId("queue_admin_service_select")
      .setPlaceholder("Select a service to manage")
      .addOptions([
        { label: "Graphic Design", value: "graphic_design" },
        { label: "Video Editing", value: "video_editing" },
        { label: "Web Development", value: "web_development" },
        { label: "Content Writing", value: "content_writing" },
      ])

    const row = new ActionRowBuilder().addComponents(selectMenu)

    const embed = new EmbedBuilder()
      .setTitle("Queue Admin Panel")
      .setDescription("Select a service to view and manage the queue")
      .setColor(0xed4245)

    await interaction.reply({
      embeds: [embed],
      components: [row],
      ephemeral: true,
    })
  },
}

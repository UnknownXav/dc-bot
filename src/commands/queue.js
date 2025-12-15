import { SlashCommandBuilder, ActionRowBuilder, StringSelectMenuBuilder, EmbedBuilder } from "discord.js"

export default {
  data: new SlashCommandBuilder().setName("queue").setDescription("Manage service queue"),

  async execute(interaction) {
    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId("queue_service_select")
      .setPlaceholder("Select a service")
      .addOptions([
        {
          label: "Graphic Design",
          description: "Queue for graphic design services",
          value: "graphic_design",
        },
        {
          label: "Video Editing",
          description: "Queue for video editing services",
          value: "video_editing",
        },
        {
          label: "Web Development",
          description: "Queue for web development services",
          value: "web_development",
        },
        {
          label: "Content Writing",
          description: "Queue for content writing services",
          value: "content_writing",
        },
      ])

    const row = new ActionRowBuilder().addComponents(selectMenu)

    const embed = new EmbedBuilder()
      .setTitle("Queue Management")
      .setDescription("Select a service to view or join the queue")
      .setColor(0x5865f2)

    await interaction.reply({
      embeds: [embed],
      components: [row],
      ephemeral: true,
    })
  },
}

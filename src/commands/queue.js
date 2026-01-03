import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ChannelType, PermissionFlagsBits } from "discord.js"
import { queueModel } from "../database/models/queue.js"
import { ticketModel } from "../database/models/ticket.js"

export default {
  data: new SlashCommandBuilder()
    .setName("queue")
    .setDescription("Add an order to the queue")
    .addUserOption((option) =>
      option.setName("handler").setDescription("The staff member handling this order").setRequired(true),
    )
    .addUserOption((option) => option.setName("buyer").setDescription("The buyer for this order").setRequired(true))
    .addStringOption((option) => option.setName("amount").setDescription("Order amount/quantity").setRequired(true))
    .addStringOption((option) => option.setName("item").setDescription("Item being ordered").setRequired(true))
    .addStringOption((option) =>
      option.setName("mop").setDescription("Method of payment (gcash/maya/paypal)").setRequired(true),
    )
    .addStringOption((option) => option.setName("price").setDescription("Price of the order").setRequired(true))
    .addChannelOption((option) =>
      option
        .setName("channel")
        .setDescription("Channel to post the queue in")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true),
    ),

  async execute(interaction) {
    await interaction.deferReply({ ephemeral: true })

    try {
      const handler = interaction.options.getUser("handler")
      const buyer = interaction.options.getUser("buyer")
      const amount = interaction.options.getString("amount")
      const item = interaction.options.getString("item")
      const mop = interaction.options.getString("mop")
      const price = interaction.options.getString("price")
      const channel = interaction.options.getChannel("channel")

      // First, get the next queue ID to use in the ticket name
      const nextQueueId = queueModel.getNextPosition ? 
        (await new Promise(resolve => resolve(queueModel.getNextPosition()))) :
        Math.floor(Math.random() * 1000000)

      // Create or find ticket channel
      let ticketChannel = interaction.guild.channels.cache.find(
        (ch) => ch.name.startsWith(`order-${buyer.username.toLowerCase()}`) && ch.type === ChannelType.GuildText,
      )

      console.log(`[v0] Looking for existing ticket channel for ${buyer.username.toLowerCase()}:`, {
        found: !!ticketChannel,
        channelId: ticketChannel?.id || null,
        channelName: ticketChannel?.name || null,
      })

      // If no existing ticket channel, create a new one with "noted" status
      if (!ticketChannel) {
        console.log(`[v0] No existing ticket channel found, creating new one...`)
        try {
          // Create "noted !" category if it doesn't exist
          let notedCategory = interaction.guild.channels.cache.find(
            (c) => c.type === ChannelType.GuildCategory && c.name.toLowerCase() === "noted !"
          )

          if (!notedCategory) {
            notedCategory = await interaction.guild.channels.create({
              name: "noted !",
              type: ChannelType.GuildCategory,
            })
          }

          // Create the ticket channel
          const permissionOverwrites = [
            {
              id: interaction.guild.id,
              deny: [PermissionFlagsBits.ViewChannel],
            },
            {
              id: buyer.id,
              allow: [
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.ReadMessageHistory,
              ],
            },
          ]

          // Add staff/admin/owner role permissions
          const staffRole = interaction.guild.roles.cache.find((r) => r.name.toLowerCase() === "staff")
          const adminRole = interaction.guild.roles.cache.find((r) => r.name.toLowerCase() === "admin")
          const ownerRole = interaction.guild.roles.cache.find((r) => r.name.toLowerCase() === "owner")

          if (staffRole) {
            permissionOverwrites.push({
              id: staffRole.id,
              allow: [
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.ReadMessageHistory,
              ],
            })
          }
          if (adminRole) {
            permissionOverwrites.push({
              id: adminRole.id,
              allow: [
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.ReadMessageHistory,
              ],
            })
          }
          if (ownerRole) {
            permissionOverwrites.push({
              id: ownerRole.id,
              allow: [
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.ReadMessageHistory,
              ],
            })
          }

          ticketChannel = await interaction.guild.channels.create({
            name: `order-${buyer.username.toLowerCase()}`,
            type: ChannelType.GuildText,
            parent: notedCategory.id,
            permissionOverwrites,
          })
        } catch (err) {
          console.error("[v0] Failed to create ticket channel:", err)
        }
      }

      const queueId = queueModel.addOrder(
        interaction.guildId,
        interaction.user.id,
        interaction.user.tag,
        handler.id,
        handler.tag,
        buyer.id,
        buyer.tag,
        amount,
        item,
        mop,
        price,
        channel.id,
        ticketChannel?.id || null,
      )

      console.log(`[v0] Queue created:`, {
        queueId: queueId,
        ticketChannelId: ticketChannel?.id || null,
        ticketChannelName: ticketChannel?.name || null,
        ticketChannelExists: !!ticketChannel,
      })

      if (!ticketChannel) {
        console.error(`[v0] ERROR: ticketChannel is null/undefined after queue creation!`)
      }

      if (ticketChannel) {
        try {
          await ticketChannel.setName(`noted . ${buyer.username} . ${amount} . ${queueId}`)
        } catch (err) {
          console.error("[v0] Failed to rename ticket channel:", err)
        }
      }

      const embed = new EmbedBuilder()
        .setTitle(`order in queue ! ${queueId}`)
        .setDescription(
          `<@${buyer.id}> - <#${ticketChannel?.id || "unknown"}>\n\n` +
            `**order** : ${item}\n` +
            `**payment** : ${mop}\n` +
            `**queued by** : <@${interaction.user.id}> !\n` +
            `**status** : noted`,
        )
        .setColor(0x5865f2)

      const selectMenu = new StringSelectMenuBuilder()
        .setCustomId(`queue_status_${queueId}`)
        .setPlaceholder("Select order status")
        .addOptions([
          {
            label: "Processing",
            description: "Mark order as processing",
            value: "processing",
            emoji: "⏳",
          },
          {
            label: "Completed",
            description: "Mark order as completed",
            value: "done",
            emoji: "✅",
          },
        ])

      const row = new ActionRowBuilder().addComponents(selectMenu)

      await channel.send({
        embeds: [embed],
        components: [row],
      })

      await interaction.editReply({
        content: `Queue entry created successfully in ${channel}!`,
      })
    } catch (error) {
      console.error("[v0] Error creating queue entry:", error)
      await interaction.editReply({
        content: "Failed to create queue entry. Please try again.",
      })
    }
  },
}

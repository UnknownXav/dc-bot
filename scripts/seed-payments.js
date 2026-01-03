import { initDb } from "../src/database/init.js"
import { paymentModel } from "../src/database/models/payment.js"

// Initialize database
await initDb()

console.log("Seeding payment methods...")

// Add GCash payment method
try {
  paymentModel.create(
    "gcash",
    "GCash Payment",
    "09690617185",
    "DENIELLE P.",
    "https://cdn.discordapp.com/attachments/1450105322428432445/1450105646455328950/gcash.jpg?ex=6941539f&is=6940021f&hm=342a4a698977c0000e2100dfd25e32a7dfa106d20871302e780afdc38d0da43d&",
    "copy number",
  )
  console.log("✓ Added GCash payment method")
} catch (error) {
  console.log("GCash already exists or error:", error.message)
}

// Add Maya payment method with QR code
try {
  paymentModel.create(
    "maya",
    "Maya Payment",
    null,
    null,
    "https://cdn.discordapp.com/attachments/1450105322428432445/1450105645868122183/maya.jpg?ex=6941539f&is=6940021f&hm=a6ae8cccc99963da241d99089f61921b600356ab8fefe02dd5d88de2c119d1f4&",
    "copy number",
  )
  console.log("✓ Added Maya payment method")
} catch (error) {
  console.log("Maya already exists or error:", error.message)
}

// Add PayPal payment method with QR code
try {
  paymentModel.create("paypal", "PayPal Payment", null, null, null, "PayPal payment details coming soon!")
  console.log("✓ Added PayPal payment method")
} catch (error) {
  console.log("PayPal already exists or error:", error.message)
}

console.log("Payment methods seeded successfully!")
process.exit(0)

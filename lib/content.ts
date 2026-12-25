import { db } from "./db";
import { envVar } from "./env";
export const defaults = {
  heroTitle: "Go further than the weekend.",
  heroText: "Project Explorer brings people together on trails, coasts and campfires.",
  intro: "We curate hosted experiences and review every one before it is listed.",
  about: "Our mission is to get people outdoors and among each other. Our vision is a community that explores with care.",
  email: envVar("ADMIN_EMAIL", "hello@example.com"),
  phone: "+91 98765 43210",
  address: "Ahmedabad, Gujarat, India",
  instagram: "https://instagram.com/projectexplorer",
};
export const defaultReviews = [
  { name: "Aarav Mehta", text: "The dawn ridge hike was unreal. Small group, zero rush, and the campfire stories stayed with me all week.", event: "Ridge camp under open skies", order: 1, active: true },
  { name: "Priya Nair", text: "Every detail felt thoughtful, from trail pacing to local food stops. Easily my favorite weekend outdoors.", event: "The long coast walk", order: 2, active: true },
  { name: "Rohan Kulkarni", text: "I showed up knowing nobody and left with four friends I still hit the trails with every month.", event: "Ridge camp under open skies", order: 3, active: true },
  { name: "Ananya Shah", text: "Our guide knew every tide pool and bird call along the shoreline. Calm, unhurried, and unforgettable.", event: "The long coast walk", order: 4, active: true },
  { name: "Kabir Verma", text: "No tourist crowds, no noisy buses—just honest miles on foot and great company around dinner.", event: "Sahyadri mist crossing", order: 5, active: true },
];
export const defaultPartners = [
  { name: "RidgeCraft Gear", url: "https://example.com", about: "Ultralight packs, tents, and trail-tested camp hardware.", logo: "/logos/ridgecraft.svg", order: 1 },
  { name: "Tideland Outpost", url: "https://example.com", about: "Coastal kayaks, reef-safe gear, and shore excursion guides.", logo: "/logos/tideland.svg", order: 2 },
  { name: "WildStride Footwear", url: "https://example.com", about: "All-terrain trail shoes built for wet rock and ridge climbs.", logo: "/logos/wildstride.svg", order: 3 },
  { name: "Campfire Roasters", url: "https://example.com", about: "Small-batch trail coffee brewed fresh at sunrise basecamps.", logo: "/logos/campfire-roasters.svg", order: 4 },
];
export async function content(): Promise<typeof defaults> {
  try {
    const rows = await db.websiteContent.findMany();
    return { ...defaults, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
  } catch (err) {
    console.error("Failed to fetch websiteContent:", err);
    return defaults;
  }
}

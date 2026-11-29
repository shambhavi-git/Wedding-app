/** Fictional sample wedding used only by the design preview. */
export const SAMPLE = {
  partnerA: "Aarav",
  partnerB: "Meera",
  dateLabel: "12 - 14 February 2027",
  place: "Udaipur, Rajasthan",
  functions: [
    {
      id: "mehendi",
      name: "Mehendi",
      day: "Fri, 12 Feb",
      time: "4:00 pm",
      venue: "Lake Terrace, Jagmandir",
      dress: "Shades of green",
    },
    {
      id: "haldi",
      name: "Haldi",
      day: "Sat, 13 Feb",
      time: "10:30 am",
      venue: "Courtyard Garden",
      dress: "Yellow and white",
    },
    {
      id: "sangeet",
      name: "Sangeet",
      day: "Sat, 13 Feb",
      time: "7:30 pm",
      venue: "Durbar Hall",
      dress: "Indo-western glam",
    },
    {
      id: "pheras",
      name: "Pheras",
      day: "Sun, 14 Feb",
      time: "6:45 pm",
      venue: "Mandap by the Lake",
      dress: "Traditional",
    },
  ],
  menus: {
    mehendi: [
      { meal: "High Tea", items: ["Masala chai and kesar badam milk", "Mini kachori with imli chutney", "Paneer tikka skewers", "Rose phirni shots"] },
      { meal: "Dinner", items: ["Dal baati churma", "Gatte ki sabzi", "Laal maas / Kathal laal maas", "Ker sangri", "Malpua with rabdi"] },
    ],
    haldi: [
      { meal: "Brunch", items: ["Poha and jalebi", "Aloo puri", "Fresh fruit and juices", "Masala chaas"] },
      { meal: "Lunch", items: ["Rajasthani kadhi pakora", "Bajre ki roti", "Seasonal sabzi", "Moong dal halwa"] },
    ],
    sangeet: [
      { meal: "Dinner", items: ["Live chaat counter", "Dal makhani", "Paneer lababdar", "Biryani (veg / non-veg)", "Gulab jamun and kulfi"] },
    ],
    pheras: [
      { meal: "Dinner", items: ["Shahi paneer", "Dum aloo", "Kesariya pulao", "Assorted breads", "Ghewar and paan"] },
    ],
  } as Record<string, { meal: string; items: string[] }[]>,
};

export const levels = [
  "First Spark", "Trail Starter", "Pathfinder", "Explorer",
  "Skill Seeker", "Apprentice", "Maker", "Trailblazer",
  "Pioneer", "Specialist", "Expert", "Champion",
  "Master", "Grandmaster", "Luminary", "Legend"
];

export const trophyGroups = [
  {
    name: "Reading and writing",
    trophies: [
      { id: "bookworm", name: "Bookworm", icon: "📚", idea: "Finish a book and share your favorite part." },
      { id: "young-author", name: "Young Author", icon: "✍️", idea: "Write and finish an original short story." },
      { id: "storyteller", name: "Storyteller", icon: "🎭", idea: "Tell a story out loud with a beginning, middle, and end." },
      { id: "word-wizard", name: "Word Wizard", icon: "🪄", idea: "Learn five new words and use them in sentences." }
    ]
  },
  {
    name: "Science and discovery",
    trophies: [
      { id: "scientist", name: "Scientist", icon: "🔬", idea: "Make a prediction, test it, and explain what happened." },
      { id: "researcher", name: "Researcher", icon: "🔎", idea: "Answer a question using two sources and share what you found." },
      { id: "curious-mind", name: "Curious Mind", icon: "💡", idea: "Ask three questions about something you notice and investigate one." },
      { id: "lab-explorer", name: "Lab Explorer", icon: "🧪", idea: "Carry out a science activity with an adult and record your observations." }
    ]
  },
  {
    name: "Building and design",
    trophies: [
      { id: "inventor", name: "Inventor", icon: "⚙️", idea: "Build and test a new idea that solves a small problem." },
      { id: "master-builder", name: "Master Builder", icon: "🧱", idea: "Build a model from a plan you drew." },
      { id: "code-crafter", name: "Code Crafter", icon: "💻", idea: "Make a short animation, game, or program that runs." },
      { id: "design-star", name: "Design Star", icon: "⭐", idea: "Sketch two designs for the same idea and explain which one you chose." }
    ]
  },
  {
    name: "Puzzles and maths",
    trophies: [
      { id: "puzzle-master", name: "Puzzle Master", icon: "🧩", idea: "Finish a tricky puzzle and share a strategy that helped." },
      { id: "number-ninja", name: "Number Ninja", icon: "🔢", idea: "Find two ways to solve the same maths problem." },
      { id: "logic-detective", name: "Logic Detective", icon: "🕵️", idea: "Use clues to solve a mystery or a logic puzzle." },
      { id: "pattern-finder", name: "Pattern Finder", icon: "🔷", idea: "Find a repeating pattern and predict what comes next." }
    ]
  },
  {
    name: "Nature and care",
    trophies: [
      { id: "gardener", name: "Gardener", icon: "🌱", idea: "Care for a plant for two weeks and notice how it changes." },
      { id: "nature-explorer", name: "Nature Explorer", icon: "🍃", idea: "Spot three plants or animals outdoors and make a field note." },
      { id: "planet-protector", name: "Planet Protector", icon: "🌍", idea: "Find a way to reuse something that would have been thrown away." },
      { id: "animal-friend", name: "Animal Friend", icon: "🐾", idea: "Learn what an animal needs and share three ways to care for it." }
    ]
  },
  {
    name: "Art and music",
    trophies: [
      { id: "sketch-artist", name: "Sketch Artist", icon: "✏️", idea: "Sketch something you can see and include three details." },
      { id: "color-mixer", name: "Color Mixer", icon: "🎨", idea: "Mix three new colors and use them in a picture." },
      { id: "rhythm-maker", name: "Rhythm Maker", icon: "🥁", idea: "Invent a short rhythm and teach it to someone." },
      { id: "craft-champion", name: "Craft Champion", icon: "✂️", idea: "Make a craft from everyday materials and show how you made it." }
    ]
  },
  {
    name: "Everyday skills",
    trophies: [
      { id: "kitchen-helper", name: "Kitchen Helper", icon: "🥣", idea: "Help measure, mix, or prepare something in the kitchen with an adult." },
      { id: "kindness-hero", name: "Kindness Hero", icon: "💛", idea: "Do something kind that helps someone feel included." },
      { id: "team-player", name: "Team Player", icon: "🤝", idea: "Work with someone on a shared goal and take turns." },
      { id: "helping-hand", name: "Helping Hand", icon: "🙌", idea: "Offer to help with a task at home or school and see it through." }
    ]
  },
  {
    name: "Personal milestones",
    trophies: [
      { id: "first-step", name: "First Step", icon: "👣", idea: "Choose a goal and take the first step toward it." },
      { id: "brave-beginner", name: "Brave Beginner", icon: "🦋", idea: "Try an activity that is new to you." },
      { id: "comeback-kid", name: "Comeback Kid", icon: "🔁", idea: "Try a different approach after something felt difficult." },
      { id: "finish-line", name: "Finish Line", icon: "🏁", idea: "Finish a project you started and share the result." }
    ]
  }
];

export const trophies = trophyGroups.flatMap(group => group.trophies);

export const levelTitle = number => `Level ${number} · ${levels[number - 1]}`;

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function creditsToDollars(credits) {
  if (!Number.isSafeInteger(credits) || credits < 0) return null;
  // One cent is five credits. Round to the nearest cent before formatting.
  const cents = (BigInt(credits) + 2n) / 5n;
  return dollars.format(Number(cents) / 100);
}

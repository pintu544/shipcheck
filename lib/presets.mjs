export const DEMO_PRESETS = [
  {
    id: "broken",
    label: "Broken example (404)",
    inputs: {
      liveUrl: "https://pintu544.github.io/rackfix/shipcheck-missing-demo-6a0f1e/",
      expectedText: "RackFix",
      repoUrl: "https://github.com/pintu544/shipcheck-missing-demo-6a0f1e",
      videoUrl: "",
    },
  },
  {
    id: "login",
    label: "Login-walled example",
    inputs: {
      liveUrl: "https://shipcheck-hackodisha.vercel.app/login",
      expectedText: "ShipCheck",
      repoUrl: "https://github.com/pintu544/shipcheck",
      videoUrl: "",
    },
  },
  {
    id: "working",
    label: "Working example — ShipCheck itself",
    inputs: {
      liveUrl: "https://shipcheck-hackodisha.vercel.app",
      expectedText: "ShipCheck",
      repoUrl: "https://github.com/pintu544/shipcheck",
      videoUrl: "https://raw.githubusercontent.com/pintu544/shipcheck/main/docs/shipcheck-demo.mp4",
    },
  },
];

const jeeMain = {
    id: "jee-main",
    name: "JEE Main",
    status: "active",
  
    description:
      "JEE Main examination simulator.",
  
    duration: 180,
  
    subjects: [
      "Physics",
      "Chemistry",
      "Mathematics",
    ],
  
    questionTypes: [
      "single-correct",
      "numerical",
    ],
  
    marking: {
      correct: 4,
      incorrect: -1,
      unanswered: 0,
    },
  };
  
  export default jeeMain;
const jeeAdvanced = {
    id: "jee-advanced",
    name: "JEE Advanced",
    status: "active",
  
    description:
      "JEE Advanced examination simulator.",
  
    duration: 180,
  
    subjects: [
      "Physics",
      "Chemistry",
      "Mathematics",
    ],
  
    questionTypes: [
      "single-correct",
      "multiple-correct",
      "numerical",
    ],
  
    marking: {
      correct: 4,
      incorrect: -1,
      unanswered: 0,
    },
  };
  
  export default jeeAdvanced;
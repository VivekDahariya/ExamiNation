const neet = {
    id: "neet",
    name: "NEET",
    status: "active",
  
    description:
      "NEET examination simulator.",
  
    duration: 200,
  
    subjects: [
      "Physics",
      "Chemistry",
      "Biology",
    ],
  
    questionTypes: [
      "single-correct",
    ],
  
    marking: {
      correct: 4,
      incorrect: -1,
      unanswered: 0,
    },
  };
  
  export default neet;
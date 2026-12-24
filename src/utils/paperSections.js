/** Questions of one subject and section, with the numbers the paper prints. */
export function groupSections(questions) {
  const groups = [];

  questions.forEach((question, index) => {
    const section = question.metadata?.section ?? null;
    const number = question.metadata?.number ?? index + 1;
    let group = groups.findLast(
      (item) => item.subject === question.subject && item.section === section
    );

    // the same number again means another part whose subject was not recognised
    if (!group || group.items.some((item) => item.number === number)) {
      group = {
        subject: question.subject,
        section,
        label: section ? `${question.subject} Section ${section}` : question.subject,
        items: [],
      };
      groups.push(group);
    }

    group.items.push({ question, index, number });
  });

  return groups;
}

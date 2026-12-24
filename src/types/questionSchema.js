export const QUESTION_TYPES = {
  SINGLE_CORRECT: "single-correct",
  MULTIPLE_CORRECT: "multiple-correct",
  NUMERICAL: "numerical",
  MATCHING: "matching",
};


export const CONTENT_TYPES = {
  TEXT: "text",
  FORMULA: "formula",
  IMAGE: "image",

  /*
   * Rich semantic content.
   *
   * FIGURE:
   *   One visual together with its caption/footnote.
   *
   * LIST:
   *   Ordered/unordered collection whose items may themselves
   *   contain text/formulas/images/rich content.
   *
   * GROUP:
   *   Related semantic content that must remain together.
   *
   * TABLE:
   *   Semantic tabular content recovered from source material.
   */
  FIGURE: "figure",
  LIST: "list",
  GROUP: "group",
  TABLE: "table",
};


export const CONTEXT_TYPES = {
  PASSAGE: "passage",
};


/* =========================================================
   CONTENT HELPERS
========================================================= */

export function textContent(value) {
  return [
    {
      type: CONTENT_TYPES.TEXT,
      value: String(value ?? ""),
    },
  ];
}


export function formulaContent(value) {
  return [
    {
      type: CONTENT_TYPES.FORMULA,
      value: String(value ?? ""),
    },
  ];
}


export function imageContent(value) {
  return [
    {
      type: CONTENT_TYPES.IMAGE,
      value: String(value ?? ""),
    },
  ];
}


/* =========================================================
   NORMALIZE CONTENT BLOCK
========================================================= */

function normalizeContentBlock(block) {
  if (
    block === null ||
    block === undefined
  ) {
    return null;
  }


  /* ---------- PLAIN STRING ---------- */

  if (typeof block === "string") {
    return {
      type: CONTENT_TYPES.TEXT,
      value: block,
    };
  }


  /* ---------- PLAIN NUMBER ---------- */

  if (typeof block === "number") {
    return {
      type: CONTENT_TYPES.TEXT,
      value: String(block),
    };
  }


  if (typeof block !== "object") {
    return null;
  }


  /* ---------- TEXT ---------- */

  if (
    block.type ===
    CONTENT_TYPES.TEXT
  ) {
    return {
      ...block,

      type:
        CONTENT_TYPES.TEXT,

      value:
        String(
          block.value ?? ""
        ),
    };
  }


  /* ---------- FORMULA ---------- */

  if (
    block.type ===
    CONTENT_TYPES.FORMULA
  ) {
    return {
      ...block,

      type:
        CONTENT_TYPES.FORMULA,

      value:
        String(
          block.value ?? ""
        ),
    };
  }


  /* ---------- IMAGE ---------- */

  if (
    block.type ===
    CONTENT_TYPES.IMAGE
  ) {
    const source =
      block.value ??
      block.src ??
      "";

    return {
      ...block,

      type:
        CONTENT_TYPES.IMAGE,

      value:
        String(source),
    };
  }


  /* =======================================================
     FIGURE
  ======================================================= */

  if (
    block.type ===
    CONTENT_TYPES.FIGURE
  ) {
    const source =
      block.value ??
      block.src ??
      "";

    if (!source) {
      return null;
    }

    return {
      ...block,

      type:
        CONTENT_TYPES.FIGURE,

      value:
        String(source),

      caption:
        normalizeContent(
          block.caption ?? []
        ),

      footnote:
        normalizeContent(
          block.footnote ?? []
        ),
    };
  }


  /* =======================================================
     LIST
  ======================================================= */

  if (
    block.type ===
    CONTENT_TYPES.LIST
  ) {
    const rawItems =
      Array.isArray(
        block.items
      )
        ? block.items
        : [];

    const items =
      rawItems
        .map(
          item =>
            normalizeContent(
              item
            )
        )
        .filter(
          item =>
            item.length > 0
        );

    if (
      items.length === 0
    ) {
      return null;
    }

    return {
      ...block,

      type:
        CONTENT_TYPES.LIST,

      ordered:
        Boolean(
          block.ordered
        ),

      items,
    };
  }


  /* =======================================================
     GROUP
  ======================================================= */

  if (
    block.type ===
    CONTENT_TYPES.GROUP
  ) {
    const content =
      normalizeContent(
        block.content ?? []
      );

    if (
      content.length === 0
    ) {
      return null;
    }

    return {
      ...block,

      type:
        CONTENT_TYPES.GROUP,

      content,

      layout:
        block.layout &&
        typeof block.layout ===
          "object"
          ? {
              ...block.layout,
            }
          : {
              mode: "flow",
            },
    };
  }


  /* =======================================================
     TABLE
  ======================================================= */

  if (
    block.type ===
    CONTENT_TYPES.TABLE
  ) {
    const rawRows =
      Array.isArray(
        block.rows
      )
        ? block.rows
        : [];

    const rows =
      rawRows
        .map(row => {
          const rawCells =
            Array.isArray(
              row?.cells
            )
              ? row.cells
              : [];

          const cells =
            rawCells.map(
              cell =>
                normalizeContent(
                  cell
                )
            );

          return {
            ...(
              row &&
              typeof row ===
                "object"
                ? row
                : {}
            ),

            cells,
          };
        })
        .filter(
          row =>
            row.cells.length > 0
        );

    if (
      rows.length === 0
    ) {
      return null;
    }

    return {
      ...block,

      type:
        CONTENT_TYPES.TABLE,

      rows,
    };
  }


  /* ---------- LEGACY TEXT BLOCK ---------- */

  if (
    typeof block.text ===
    "string"
  ) {
    return {
      type:
        CONTENT_TYPES.TEXT,

      value:
        block.text,
    };
  }


  /*
   * Unknown objects remain deliberately discarded.
   *
   * Never stringify arbitrary objects.
   */
  return null;
}


/* =========================================================
   NORMALIZE CONTENT ARRAY
========================================================= */

export function normalizeContent(content) {
  if (
    content === null ||
    content === undefined
  ) {
    return [];
  }


  /* ---------- ARRAY ---------- */

  if (Array.isArray(content)) {
    return content
      .map(
        normalizeContentBlock
      )
      .filter(Boolean);
  }


  /* ---------- STRING / NUMBER ---------- */

  if (
    typeof content === "string" ||
    typeof content === "number"
  ) {
    return textContent(
      content
    );
  }


  if (
    typeof content !==
    "object"
  ) {
    return [];
  }


  /*
   * Typed semantic blocks must be checked BEFORE the
   * generic { content: [...] } container.
   */
  if (
    content.type ===
      CONTENT_TYPES.TEXT ||
    content.type ===
      CONTENT_TYPES.FORMULA ||
    content.type ===
      CONTENT_TYPES.IMAGE ||
    content.type ===
      CONTENT_TYPES.FIGURE ||
    content.type ===
      CONTENT_TYPES.LIST ||
    content.type ===
      CONTENT_TYPES.GROUP ||
    content.type ===
      CONTENT_TYPES.TABLE
  ) {
    const normalizedBlock =
      normalizeContentBlock(
        content
      );

    return normalizedBlock
      ? [normalizedBlock]
      : [];
  }


  /* =======================================================
     NORMALIZED QUESTION/OPTION CONTAINER
  ======================================================= */

  if (
    Array.isArray(
      content.content
    )
  ) {
    const normalized =
      normalizeContent(
        content.content
      );

    if (
      Array.isArray(
        content.images
      )
    ) {
      content.images.forEach(
        image => {
          if (
            typeof image ===
            "string"
          ) {
            normalized.push({
              type:
                CONTENT_TYPES.IMAGE,

              value:
                image,
            });

            return;
          }

          if (
            image &&
            typeof image ===
              "object"
          ) {
            const source =
              image.value ??
              image.src ??
              null;

            if (source) {
              normalized.push({
                ...image,

                type:
                  CONTENT_TYPES.IMAGE,

                value:
                  String(source),

                alt:
                  image.alt ??
                  "Question diagram",
              });
            }
          }
        }
      );
    }

    return normalized;
  }


  /* =======================================================
     LEGACY FORMAT
  ======================================================= */

  if (
    typeof content.text ===
    "string"
  ) {
    const normalized =
      textContent(
        content.text
      );

    if (
      Array.isArray(
        content.formulas
      )
    ) {
      content.formulas.forEach(
        formula => {
          if (
            typeof formula ===
            "string"
          ) {
            normalized.push({
              type:
                CONTENT_TYPES.FORMULA,

              value:
                formula,
            });

            return;
          }

          if (
            formula &&
            typeof formula ===
              "object"
          ) {
            const value =
              formula.value ??
              formula.latex ??
              null;

            if (
              value !== null
            ) {
              normalized.push({
                ...formula,

                type:
                  CONTENT_TYPES.FORMULA,

                value:
                  String(value),
              });
            }
          }
        }
      );
    }

    if (
      Array.isArray(
        content.images
      )
    ) {
      content.images.forEach(
        image => {
          if (
            typeof image ===
            "string"
          ) {
            normalized.push({
              type:
                CONTENT_TYPES.IMAGE,

              value:
                image,
            });

            return;
          }

          if (
            image &&
            typeof image ===
              "object"
          ) {
            const source =
              image.value ??
              image.src ??
              null;

            if (source) {
              normalized.push({
                ...image,

                type:
                  CONTENT_TYPES.IMAGE,

                value:
                  String(source),

                alt:
                  image.alt ??
                  "Question diagram",
              });
            }
          }
        }
      );
    }

    return normalized;
  }


  return [];
}


/* =========================================================
   SHARED QUESTION CONTEXT
========================================================= */

/*
 * Passage is NOT a question type.
 *
 * It is contextual material referenced by an ordinary child
 * question:
 *
 * {
 *   type: "multiple-correct",
 *
 *   context: {
 *     id: "...",
 *     type: "passage",
 *     label: "PARAGRAPH 1",
 *     content: [...]
 *   },
 *
 *   question: {
 *     content: [...]
 *   }
 * }
 *
 * This preserves the existing response/palette/scoring model.
 */

export function normalizeQuestionContext(
  context
) {
  if (
    !context ||
    typeof context !==
      "object"
  ) {
    return null;
  }


  const content =
    normalizeContent(
      context.content ?? []
    );


  if (
    content.length ===
    0
  ) {
    return null;
  }


  return {
    ...context,

    id:
      context.id ??
      null,

    type:
      context.type ??
      CONTEXT_TYPES.PASSAGE,

    label:
      context.label ??
      null,

    number:
      context.number ??
      null,

    content,

    source:
      context.source ??
      null,

    metadata: {
      ...(
        context.metadata ??
        {}
      ),
    },
  };
}


export function normalizeQuestionContexts(
  contexts
) {
  if (
    !Array.isArray(
      contexts
    )
  ) {
    return [];
  }


  return contexts
    .map(
      normalizeQuestionContext
    )
    .filter(Boolean);
}


/* =========================================================
   DIRECT MATCHING
========================================================= */

/*
 * Direct matching is a real answer type.
 *
 * Example:
 *
 * Column I:
 *   A, B, C, D
 *
 * Column II:
 *   P, Q, R, S, T
 *
 * Each left-side entry can match one or more right-side
 * entries.
 *
 * Runtime / canonical answer:
 *
 * {
 *   A: ["R"],
 *   B: ["P", "S"],
 *   C: ["T"],
 *   D: ["Q"]
 * }
 */

function normalizeMatchingSide(
  items,
  defaultIdFactory
) {
  if (
    !Array.isArray(items)
  ) {
    return [];
  }


  return items
    .map(
      (item, index) => {
        if (
          item === null ||
          item === undefined
        ) {
          return null;
        }


        if (
          typeof item === "string" ||
          typeof item === "number"
        ) {
          return {
            id:
              String(
                defaultIdFactory(
                  index
                )
              ),

            content:
              normalizeContent(
                item
              ),
          };
        }


        if (
          typeof item !==
          "object"
        ) {
          return null;
        }


        const id =
          item.id ??
          item.label ??
          defaultIdFactory(
            index
          );


        return {
          ...item,

          id:
            String(id),

          content:
            normalizeContent(
              item.content ??
              item.text ??
              ""
            ),
        };
      }
    )
    .filter(Boolean);
}


function normalizeMatchingAnswer(
  answer
) {
  if (
    !answer ||
    typeof answer !==
      "object" ||
    Array.isArray(answer)
  ) {
    return {};
  }


  const normalized = {};


  for (
    const [
      leftId,
      matches,
    ] of Object.entries(
      answer
    )
  ) {
    if (
      Array.isArray(matches)
    ) {
      normalized[
        String(leftId)
      ] = [
        ...new Set(
          matches
            .filter(
              value =>
                value !==
                  null &&
                value !==
                  undefined
            )
            .map(String)
        ),
      ];

      continue;
    }


    if (
      matches !== null &&
      matches !== undefined
    ) {
      normalized[
        String(leftId)
      ] = [
        String(matches),
      ];
    }
  }


  return normalized;
}


export function normalizeMatching(
  matching
) {
  if (
    !matching ||
    typeof matching !==
      "object"
  ) {
    return null;
  }


  /*
   * Default IDs follow the JEE Advanced direct-matching
   * convention:
   *
   * Column I  -> A, B, C, D...
   * Column II -> P, Q, R, S, T...
   *
   * Explicit IDs from source data always take priority.
   */

  const left =
    normalizeMatchingSide(
      matching.left,
      index =>
        String.fromCharCode(
          65 + index
        )
    );


  const right =
    normalizeMatchingSide(
      matching.right,
      index =>
        String.fromCharCode(
          80 + index
        )
    );


  if (
    left.length === 0 ||
    right.length === 0
  ) {
    return null;
  }


  return {
    ...matching,

    leftLabel:
      matching.leftLabel ??
      "Column I",

    rightLabel:
      matching.rightLabel ??
      "Column II",

    left,

    right,

    allowMultiplePerLeft:
      matching
        .allowMultiplePerLeft !==
      false,

    allowReuse:
      matching.allowReuse !==
      false,
  };
}


/* =========================================================
   NORMALIZE QUESTION
========================================================= */

export function normalizeQuestion(
  question
) {
  const normalizedQuestionContent =
    normalizeContent(
      question.question
    );


  /*
   * Numerical and direct-matching questions do not use the
   * ordinary MCQ options[] response model.
   */
  const normalizedOptions =
    question.type ===
      QUESTION_TYPES.NUMERICAL ||
    question.type ===
      QUESTION_TYPES.MATCHING
      ? []
      : (
          question.options ||
          []
        ).map(
          (
            option,
            index
          ) => {
            if (
              option &&
              typeof option ===
                "object"
            ) {
              return {
                ...option,

                id:
                  option.id ??
                  String.fromCharCode(
                    65 + index
                  ),

                content:
                  normalizeContent(
                    option.content ??
                    option.text ??
                    ""
                  ),

                images:
                  Array.isArray(
                    option.images
                  )
                    ? option.images
                    : [],
              };
            }


            return {
              id:
                String.fromCharCode(
                  65 + index
                ),

              content:
                normalizeContent(
                  option
                ),

              images: [],
            };
          }
        );


  /*
   * Preserve both forms:
   *
   * context:
   *   Runtime convenience for the normal one-passage case.
   *
   * contexts:
   *   Parser/evidence representation capable of preserving
   *   more than one contextual relationship in the future.
   */

  const normalizedContexts =
    normalizeQuestionContexts(
      question.contexts
    );


  const normalizedDirectContext =
    normalizeQuestionContext(
      question.context
    );


  /*
   * Drafts currently contain both `context` and `contexts`.
   *
   * Prefer the explicitly supplied singular context when it
   * exists. Otherwise use the first valid context from the
   * collection.
   */

  const normalizedContext =
    normalizedDirectContext ??
    normalizedContexts[0] ??
    null;


  /*
   * If a source provides only singular `context`, retain a
   * consistent contexts collection as well.
   */

  const finalContexts =
    normalizedContexts.length > 0
      ? normalizedContexts
      : normalizedContext
        ? [normalizedContext]
        : [];


  /*
   * Matching structure exists only for a dedicated direct
   * matching question.
   */

  const normalizedMatching =
    question.type ===
    QUESTION_TYPES.MATCHING
      ? normalizeMatching(
          question.matching
        )
      : null;


  /*
   * Matching answers are maps:
   *
   * {
   *   A: ["P", "R"],
   *   B: ["Q"]
   * }
   *
   * Existing answer representations for all other question
   * types remain untouched.
   */

  const normalizedCorrectAnswer =
    question.type ===
    QUESTION_TYPES.MATCHING
      ? normalizeMatchingAnswer(
          question.correctAnswer
        )
      : question.correctAnswer ??
        null;


  return {
    ...question,

    context:
      normalizedContext,

    contexts:
      finalContexts,

    question: {
      content:
        normalizedQuestionContent,

      images:
        Array.isArray(
          question.question
            ?.images
        )
          ? question.question
              .images
          : [],
    },

    options:
      normalizedOptions,

    matching:
      normalizedMatching,

    correctAnswer:
      normalizedCorrectAnswer,

    chapter:
      question.chapter ??
      null,

    topic:
      question.topic ??
      null,

    marking:
      question.marking ??
      null,

    numerical:
      question.numerical ??
      null,

    source:
      question.source ??
      null,

    metadata: {
      ...(
        question.metadata ??
        {}
      ),

      source:
        question.metadata
          ?.source ??
        question.source ??
        null,

      sourcePage:
        question.metadata
          ?.sourcePage ??
        null,

      confidence:
        question.metadata
          ?.confidence ??
        null,
    },
  };
}


/* =========================================================
   CREATE QUESTION
========================================================= */

export function createQuestion({
  id,
  subject,
  chapter = null,
  topic = null,
  type,
  context = null,
  contexts = [],
  question,
  options = [],
  correctAnswer = null,
  marking = null,
  numerical = null,
  matching = null,
  source = null,
  metadata = {},
}) {
  return normalizeQuestion({
    id,
    subject,
    chapter,
    topic,
    type,
    context,
    contexts,
    question,
    options,
    correctAnswer,
    marking,
    numerical,
    matching,
    source,
    metadata,
  });
}
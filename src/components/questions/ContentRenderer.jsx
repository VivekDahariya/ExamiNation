import "katex/dist/katex.min.css";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import katex from "katex";


/* =========================================================
   FORMULA
========================================================= */

function FormulaRenderer({
  value,
}) {
  const ref =
    useRef(null);


  useEffect(() => {
    if (!ref.current) {
      return;
    }


    const formula =
      value === null ||
      value === undefined
        ? ""
        : String(value);


    try {
      katex.render(
        formula,
        ref.current,
        {
          throwOnError:
            false,

          displayMode:
            false,

          strict:
            false,
        }
      );
    } catch {
      ref.current.textContent =
        formula;
    }
  }, [value]);


  return (
    <span
      ref={ref}
      className="question-formula"
    />
  );
}


/* =========================================================
   IMAGE PRESENTATION
========================================================= */

const IMAGE_PRESENTATION = {
  "option-image": {
    maxWidth:
      320,

    maxHeight:
      220,

    margin:
      "8px auto",
  },


  "small-symbol": {
    maxWidth:
      160,

    maxHeight:
      120,

    margin:
      "4px auto",
  },


  "reaction": {
    maxWidth:
      680,

    maxHeight:
      420,

    margin:
      "12px auto",
  },


  "reference-figure": {
    maxWidth:
      620,

    maxHeight:
      420,

    margin:
      "12px auto",
  },


  "stem-diagram": {
    maxWidth:
      760,

    maxHeight:
      460,

    margin:
      "12px auto",
  },


  "figure": {
    maxWidth:
      720,

    maxHeight:
      450,

    margin:
      "12px auto",
  },


  "image": {
    maxWidth:
      720,

    maxHeight:
      450,

    margin:
      "10px auto",
  },
};


function inferImageRole({
  role,
  presentation,
  metadata,
  figure = false,
}) {
  const explicitRole =
    presentation?.role ??
    role ??
    null;


  if (
    explicitRole &&
    IMAGE_PRESENTATION[
      explicitRole
    ]
  ) {
    return explicitRole;
  }


  /*
   * Visual option recovery is authoritative evidence that
   * this image is an answer-option asset.
   */
  if (
    metadata?.source ===
    "pdf-visual-recovery"
  ) {
    return "option-image";
  }


  if (figure) {
    return "figure";
  }


  return "image";
}


function resolveImagePresentation({
  role,
  presentation,
  metadata,
  figure,
}) {
  const resolvedRole =
    inferImageRole({
      role,
      presentation,
      metadata,
      figure,
    });


  const defaults =
    IMAGE_PRESENTATION[
      resolvedRole
    ] ??
    IMAGE_PRESENTATION.image;


  return {
    role:
      resolvedRole,


    maxWidth:
      Number.isFinite(
        presentation?.maxWidth
      )
        ? presentation.maxWidth
        : defaults.maxWidth,


    maxHeight:
      Number.isFinite(
        presentation?.maxHeight
      )
        ? presentation.maxHeight
        : defaults.maxHeight,


    margin:
      presentation?.margin ??
      defaults.margin,


    align:
      presentation?.align ??
      "center",


    allowUpscale:
      presentation?.allowUpscale ===
      true,
  };
}


/* =========================================================
   IMAGE
========================================================= */

function ImageRenderer({
  src,
  alt = "Question diagram",
  role = null,
  presentation = null,
  metadata = null,
  figure = false,
}) {
  const [
    dimensions,
    setDimensions,
  ] = useState(null);


  if (!src) {
    return null;
  }


  const resolved =
    resolveImagePresentation({
      role,
      presentation,
      metadata,
      figure,
    });


  const alignItems =
    resolved.align === "left"
      ? "flex-start"
      : resolved.align === "right"
        ? "flex-end"
        : "center";


  /*
   * We never force a small image to become large.
   *
   * Width/height remain auto.
   * maxWidth/maxHeight only constrain oversized assets.
   */
  const imageStyle = {
    display:
      "block",

    width:
      "auto",

    height:
      "auto",

    maxWidth:
      `min(100%, ${resolved.maxWidth}px)`,

    maxHeight:
      `${resolved.maxHeight}px`,

    objectFit:
      "contain",
  };


  /*
   * Explicit upscale support exists for future controlled
   * presentation metadata, but is OFF by default.
   */
  if (
    resolved.allowUpscale &&
    dimensions?.width &&
    dimensions.width <
      resolved.maxWidth
  ) {
    imageStyle.width =
      "100%";
  }


  return (
    <span
      className={[
        "question-image-wrapper",
        `question-image-role-${resolved.role}`,
      ].join(" ")}

      data-image-role={
        resolved.role
      }

      data-natural-width={
        dimensions?.width ??
        undefined
      }

      data-natural-height={
        dimensions?.height ??
        undefined
      }

      style={{
        display:
          "flex",

        flexDirection:
          "column",

        alignItems,

        width:
          "100%",

        margin:
          resolved.margin,
      }}
    >
      <img
        src={src}
        alt={alt}
        className="question-image"

        onLoad={
          event => {
            const image =
              event.currentTarget;


            setDimensions({
              width:
                image.naturalWidth,

              height:
                image.naturalHeight,

              aspectRatio:
                image.naturalHeight
                  ? image.naturalWidth /
                    image.naturalHeight
                  : null,
            });
          }
        }

        style={
          imageStyle
        }
      />
    </span>
  );
}


/* =========================================================
   NORMALIZER

   Important rule:

   Typed semantic blocks are recognized BEFORE the generic
   { content: [...] } container.

   Otherwise:

   {
     type: "group",
     content: [...]
   }

   would be flattened and its relationship would disappear.
========================================================= */

function normalizeContent(
  input
) {
  if (
    input === null ||
    input === undefined
  ) {
    return [];
  }


  /* ---------- STRING ---------- */

  if (
    typeof input ===
    "string"
  ) {
    return [
      {
        type:
          "text",

        value:
          input,
      },
    ];
  }


  /* ---------- NUMBER ---------- */

  if (
    typeof input ===
    "number"
  ) {
    return [
      {
        type:
          "text",

        value:
          String(input),
      },
    ];
  }


  /* ---------- ARRAY ---------- */

  if (
    Array.isArray(input)
  ) {
    const blocks = [];


    input.forEach(
      item => {
        blocks.push(
          ...normalizeContent(
            item
          )
        );
      }
    );


    return blocks;
  }


  /* ---------- OBJECT ---------- */

  if (
    typeof input ===
    "object"
  ) {

    /* =====================================================
       TEXT
    ===================================================== */

    if (
      input.type ===
      "text"
    ) {
      return [
        {
          ...input,

          type:
            "text",

          value:
            input.value ===
              null ||
            input.value ===
              undefined
              ? ""
              : String(
                  input.value
                ),
        },
      ];
    }


    /* =====================================================
       FORMULA
    ===================================================== */

    if (
      input.type ===
      "formula"
    ) {
      return [
        {
          ...input,

          type:
            "formula",

          value:
            input.value ===
              null ||
            input.value ===
              undefined
              ? ""
              : String(
                  input.value
                ),
        },
      ];
    }


    /* =====================================================
       IMAGE
    ===================================================== */

    if (
      input.type ===
      "image"
    ) {
      const source =
        input.value ??
        input.src ??
        null;


      if (!source) {
        return [];
      }


      return [
        {
          ...input,

          type:
            "image",

          value:
            source,

          alt:
            input.alt ??
            "Question diagram",
        },
      ];
    }


    /* =====================================================
       FIGURE
    ===================================================== */

    if (
      input.type ===
      "figure"
    ) {
      const source =
        input.value ??
        input.src ??
        null;


      if (!source) {
        return [];
      }


      return [
        {
          ...input,

          type:
            "figure",

          value:
            source,

          alt:
            input.alt ??
            "Question figure",

          caption:
            normalizeContent(
              input.caption ??
              []
            ),

          footnote:
            normalizeContent(
              input.footnote ??
              []
            ),
        },
      ];
    }


    /* =====================================================
       LIST
    ===================================================== */

    if (
      input.type ===
      "list"
    ) {
      const items =
        Array.isArray(
          input.items
        )
          ? input.items
              .map(
                item =>
                  normalizeContent(
                    item
                  )
              )
              .filter(
                item =>
                  item.length >
                  0
              )
          : [];


      if (
        items.length === 0
      ) {
        return [];
      }


      return [
        {
          ...input,

          type:
            "list",

          ordered:
            Boolean(
              input.ordered
            ),

          items,
        },
      ];
    }


    /* =====================================================
       GROUP
    ===================================================== */

    if (
      input.type ===
      "group"
    ) {
      const content =
        normalizeContent(
          input.content ??
          []
        );


      if (
        content.length === 0
      ) {
        return [];
      }


      return [
        {
          ...input,

          type:
            "group",

          content,

          layout:
            input.layout &&
            typeof input.layout ===
              "object"
              ? input.layout
              : {
                  mode:
                    "flow",
                },
        },
      ];
    }


    /* =====================================================
       TABLE
    ===================================================== */

    if (
      input.type ===
      "table"
    ) {
      const rows =
        Array.isArray(
          input.rows
        )
          ? input.rows
              .map(
                row => {
                  const cells =
                    Array.isArray(
                      row?.cells
                    )
                      ? row.cells.map(
                          cell =>
                            normalizeContent(
                              cell
                            )
                        )
                      : [];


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
                }
              )
              .filter(
                row =>
                  row.cells
                    .length >
                  0
              )
          : [];


      if (
        rows.length === 0
      ) {
        return [];
      }


      return [
        {
          ...input,

          type:
            "table",

          rows,
        },
      ];
    }


    /* =====================================================
       QUESTION / OPTION CONTAINER
    ===================================================== */

    if (
      Array.isArray(
        input.content
      )
    ) {
      const blocks =
        normalizeContent(
          input.content
        );


      if (
        Array.isArray(
          input.images
        )
      ) {
        input.images.forEach(
          image => {
            if (
              typeof image ===
              "string"
            ) {
              blocks.push({
                type:
                  "image",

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
                image.src ??
                image.value ??
                null;


              if (source) {
                blocks.push({
                  ...image,

                  type:
                    "image",

                  value:
                    source,

                  alt:
                    image.alt ??
                    "Question diagram",
                });
              }
            }
          }
        );
      }


      return blocks;
    }


    /* =====================================================
       LEGACY FORMAT
    ===================================================== */

    if (
      typeof input.text ===
      "string"
    ) {
      const blocks = [
        {
          type:
            "text",

          value:
            input.text,
        },
      ];


      if (
        Array.isArray(
          input.formulas
        )
      ) {
        input.formulas.forEach(
          formula => {
            if (
              typeof formula ===
              "string"
            ) {
              blocks.push({
                type:
                  "formula",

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
                blocks.push({
                  type:
                    "formula",

                  value:
                    String(
                      value
                    ),
                });
              }
            }
          }
        );
      }


      if (
        Array.isArray(
          input.images
        )
      ) {
        input.images.forEach(
          image => {
            if (
              typeof image ===
              "string"
            ) {
              blocks.push({
                type:
                  "image",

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
                image.src ??
                image.value ??
                null;


              if (source) {
                blocks.push({
                  ...image,

                  type:
                    "image",

                  value:
                    source,

                  alt:
                    image.alt ??
                    "Question diagram",
                });
              }
            }
          }
        );
      }


      return blocks;
    }


    /*
     * Unknown objects are deliberately discarded.
     *
     * Never stringify arbitrary objects.
     */
    return [];
  }


  return [];
}


/* =========================================================
   FIGURE
========================================================= */

function FigureRenderer({
  block,
}) {
  const hasCaption =
    Array.isArray(
      block.caption
    ) &&
    block.caption.length > 0;


  const hasFootnote =
    Array.isArray(
      block.footnote
    ) &&
    block.footnote.length > 0;


  return (
    <span
      className="question-figure"

      data-figure-role={
        block.presentation
          ?.role ??
        block.role ??
        "figure"
      }

      style={{
        display:
          "block",

        margin:
          "12px 0",
      }}
    >
      <ImageRenderer
        src={
          block.value
        }

        alt={
          block.alt
        }

        role={
          block.role
        }

        presentation={
          block.presentation
        }

        metadata={
          block.metadata
        }

        figure
      />


      {hasCaption && (
        <span
          className="question-figure-caption"

          style={{
            display:
              "block",

            marginTop:
              "6px",

            textAlign:
              "center",
          }}
        >
          <ContentRenderer
            content={
              block.caption
            }
          />
        </span>
      )}


      {hasFootnote && (
        <span
          className="question-figure-footnote"

          style={{
            display:
              "block",

            marginTop:
              "4px",

            fontSize:
              "0.9em",

            opacity:
              0.8,
          }}
        >
          <ContentRenderer
            content={
              block.footnote
            }
          />
        </span>
      )}
    </span>
  );
}


/* =========================================================
   LIST
========================================================= */

function ListRenderer({
  block,
}) {
  const ListTag =
    block.ordered
      ? "ol"
      : "ul";


  return (
    <ListTag
      className="question-list"

      style={{
        margin:
          "8px 0",

        paddingLeft:
          "24px",
      }}
    >
      {block.items.map(
        (
          item,
          index
        ) => (
          <li
            key={
              `list-item-${index}`
            }
          >
            <ContentRenderer
              content={
                item
              }
            />
          </li>
        )
      )}
    </ListTag>
  );
}


/* =========================================================
   GROUP
========================================================= */

function GroupRenderer({
  block,
}) {
  const mode =
    block.layout?.mode ??
    "flow";


  if (
    mode === "grid"
  ) {
    return (
      <span
        className="question-group question-group-grid"

        style={{
          display:
            "grid",

          gridTemplateColumns:
            "repeat(auto-fit, minmax(180px, 1fr))",

          gap:
            "12px",

          margin:
            "8px 0",
        }}
      >
        {block.content.map(
          (
            item,
            index
          ) => (
            <span
              key={
                `group-grid-${index}`
              }
            >
              <ContentRenderer
                content={[
                  item,
                ]}
              />
            </span>
          )
        )}
      </span>
    );
  }


  return (
    <span
      className="question-group question-group-flow"
    >
      <ContentRenderer
        content={
          block.content
        }
      />
    </span>
  );
}


/* =========================================================
   TABLE
========================================================= */

function TableRenderer({
  block,
}) {
  return (
    <span
      className="question-table-wrapper"

      style={{
        display:
          "block",

        width:
          "100%",

        overflowX:
          "auto",

        margin:
          "12px 0",
      }}
    >
      <table
        className={
          block.ruled
            ? "question-table ruled"
            : "question-table"
        }

        style={{
          borderCollapse:
            "collapse",

          width:
            "100%",
        }}
      >
        <tbody>
          {block.rows.map(
            (
              row,
              rowIndex
            ) => (
              <tr
                key={
                  `table-row-${rowIndex}`
                }
              >
                {row.cells.map(
                  (
                    cell,
                    cellIndex
                  ) => (
                    <td
                      key={
                        `table-cell-${rowIndex}-${cellIndex}`
                      }

                      {...(
                        row.spans?.[
                          cellIndex
                        ] ??
                        {}
                      )}
                      style={{
                        border:
                          "1px solid currentColor",

                        padding:
                          "8px",

                        verticalAlign:
                          "top",
                      }}
                    >
                      <ContentRenderer
                        content={
                          cell
                        }
                      />
                    </td>
                  )
                )}
              </tr>
            )
          )}
        </tbody>
      </table>
    </span>
  );
}


/* =========================================================
   SINGLE BLOCK RENDERER
========================================================= */

function RenderBlock({
  block,
  index,
}) {
  if (
    block.type ===
    "text"
  ) {
    return (
      <span
        key={
          `text-${index}`
        }

        style={
          block.bold || block.italic
            ? {
                fontWeight:
                  block.bold
                    ? 700
                    : undefined,
                fontStyle:
                  block.italic
                    ? "italic"
                    : undefined,
              }
            : undefined
        }
      >
        {block.value}
      </span>
    );
  }


  if (
    block.type ===
    "formula"
  ) {
    return (
      <FormulaRenderer
        key={
          `formula-${index}`
        }

        value={
          block.value
        }
      />
    );
  }


  if (
    block.type ===
    "image"
  ) {
    return (
      <ImageRenderer
        key={
          `image-${index}`
        }

        src={
          block.value
        }

        alt={
          block.alt
        }

        role={
          block.role
        }

        presentation={
          block.presentation
        }

        metadata={
          block.metadata
        }
      />
    );
  }


  if (
    block.type ===
    "figure"
  ) {
    return (
      <FigureRenderer
        key={
          `figure-${index}`
        }

        block={
          block
        }
      />
    );
  }


  if (
    block.type ===
    "list"
  ) {
    return (
      <ListRenderer
        key={
          `list-${index}`
        }

        block={
          block
        }
      />
    );
  }


  if (
    block.type ===
    "group"
  ) {
    return (
      <GroupRenderer
        key={
          `group-${index}`
        }

        block={
          block
        }
      />
    );
  }


  if (
    block.type ===
    "table"
  ) {
    return (
      <TableRenderer
        key={
          `table-${index}`
        }

        block={
          block
        }
      />
    );
  }


  return null;
}


/* =========================================================
   CONTENT RENDERER
========================================================= */

function ContentRenderer({
  content,
}) {
  const blocks =
    normalizeContent(
      content
    );


  if (
    blocks.length === 0
  ) {
    return null;
  }


  return (
    <span className="question-content-block">
      {blocks.map(
        (
          block,
          index
        ) => (
          <RenderBlock
            key={
              `${block.type ?? "block"}-${index}`
            }

            block={
              block
            }

            index={
              index
            }
          />
        )
      )}
    </span>
  );
}


export default ContentRenderer;
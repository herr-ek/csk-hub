import { expect, test } from "bun:test"
import { formatGroupLabel, GroupType, PositionCode, positionCodeKey } from "@csk-hub/shared/core/org-structure"
import { createTranslator } from "use-intl/core"
import { getMessages } from "./messages"

for (const [locale, board, parents] of [
  ["en", "Board 26/27", "Section parents"],
  ["sv", "Styrelse 26/27", "Föräldramötet"],
  ["de", "Vorstand 26/27", "Stimmeltern"]
] as const) {
  test(`${locale} derives fixed labels and preserves individual names`, () => {
    const translate = createTranslator({ locale, messages: getMessages(locale), namespace: "Groups" })
    expect(formatGroupLabel({ type: GroupType.Board, name: null, organisationYear: 2026 }, translate)).toBe(board)
    expect(formatGroupLabel({ type: GroupType.ParentsMeeting, name: null, organisationYear: null }, translate)).toBe(
      parents
    )
    expect(
      formatGroupLabel({ type: GroupType.GigGroup, name: "Summer concert", organisationYear: null }, translate)
    ).toBe("Summer concert")
    const key = positionCodeKey(PositionCode.Secretary)
    expect(translate(`positionLabels.${key}`)).toBe(getMessages(locale).Groups.positionLabels.Secretary)
  })
}

for (const locale of ["en", "sv", "de"] as const) {
  test(`${locale} derives Section names from the Choir and Section Voice`, () => {
    const translate = createTranslator({ locale, messages: getMessages(locale), namespace: "Groups" })
    for (const [choirName, sectionVoice, expected] of [
      ["MK", "B1", "MKB1"],
      ["DK", "A2", "DKA2"],
      ["KK", "B", "KKB"]
    ] as const) {
      expect(
        formatGroupLabel(
          { type: GroupType.Section, name: null, organisationYear: null, choirName, sectionVoice },
          translate
        )
      ).toBe(expected)
    }
    expect(
      formatGroupLabel(
        { type: GroupType.Section, name: null, organisationYear: null, choirName: "Renamed KK", sectionVoice: "B" },
        translate
      )
    ).toBe("Renamed KKB")
  })
}

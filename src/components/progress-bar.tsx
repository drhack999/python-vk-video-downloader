import React from 'react'
import {Text} from 'ink'
import {useTheme} from '../theme.js'
export function ProgressBar({percent, width = 34}: {percent: number; width?: number}) {
  const theme = useTheme()
  const clamped = Math.max(0, Math.min(1, percent))
  const filledCount = Math.round(clamped * width)
  const {filled, empty, head} = theme.progress
  const hasHead = Boolean(head && filledCount > 0 && filledCount < width)
  const bodyCount = hasHead ? filledCount - 1 : filledCount
  const emptyCount = Math.max(0, width - filledCount)
  return (
    <Text>
      <Text color={theme.accent ?? theme.primary}>{filled.repeat(bodyCount)}</Text>
      {hasHead ? <Text color={theme.secondaryAccent ?? theme.primary}>{head}</Text> : null}
      <Text color={theme.gray} dimColor={theme.dimSecondary}>{empty.repeat(emptyCount)}</Text>
      <Text color={theme.primary}> {`${Math.round(clamped * 100)}%`.padStart(4)}</Text>
    </Text>
  )
}
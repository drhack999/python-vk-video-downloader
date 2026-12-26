import React, {useState} from 'react'
import {Box, Text, useInput} from 'ink'
import Spinner from 'ink-spinner'
import type {Strings} from '../i18n.js'
import type {AppConfig} from '../lib/config.js'
import {truncate, wrapText} from '../lib/format.js'
import {isHotkey} from '../lib/hotkeys.js'
import {maskIp, type IpProbe, type NetworkReport} from '../lib/network.js'
import {useTheme} from '../theme.js'
import {Panel} from './panel.js'

function verdictCopy(
  report: NetworkReport,
  dict: Strings,
): {title: string; tip: string; tone: 'ok' | 'warn' | 'err'} {
  const {verdict, global} = report
  if (verdict.status === 'split_ok') {
    return {title: dict.netVerdictSplitOk, tip: dict.netVerdictSplitOkTip, tone: 'ok'}
  }
  if (verdict.status === 'not_split') {
    return {title: dict.netVerdictNotSplit, tip: dict.netVerdictNotSplitTip, tone: 'warn'}
  }
  if (verdict.status === 'direct_ru') {
    return {
      title: dict.netVerdictDirectRu(global?.country ?? 'RU'),
      tip: dict.netVerdictDirectRuTip,
      tone: 'warn',
    }
  }
  if (verdict.status === 'restricted_other') {
    return {
      title: dict.netVerdictRestrictedOther(global?.country ?? '??'),
      tip: dict.netVerdictRestrictedOtherTip,
      tone: 'err',
    }
  }
  if (verdict.status === 'global_only') {
    return {title: dict.netVerdictGlobalOnly, tip: dict.netVerdictGlobalOnlyTip, tone: 'warn'}
  }
  return {title: dict.netVerdictUnavailable, tip: dict.netVerdictUnavailableTip, tone: 'err'}
}

function formatProbe(probe: IpProbe | null, reveal: boolean): string {
  if (!probe) return 'timeout / unavailable'
  const ip = reveal ? probe.ip : maskIp(probe.ip)
  const cc = probe.country ?? '??'
  const meta = [probe.city, probe.source, `${probe.latencyMs}ms`].filter(Boolean).join(' · ')
  return `${cc}  ${ip}  (${meta})`
}

export function NetworkPanelView({
  report,
  loading,
  revealIp,
  config,
  dict,
  width,
}: {
  report: NetworkReport | null
  loading: boolean
  revealIp: boolean
  config: AppConfig
  dict: Strings
  width: number
}) {
  const theme = useTheme()
  const panelW = Math.max(54, Math.min(76, width))
  const innerW = panelW - 6

  const summary = report ? verdictCopy(report, dict) : undefined
  const verdictColor =
    summary?.tone === 'ok' ? theme.ok : summary?.tone === 'warn' ? theme.warn : theme.err
  const verdictGlyph =
    summary?.tone === 'ok' ? theme.icons.ok : summary?.tone === 'warn' ? theme.icons.warn : theme.icons.err

  return (
    <Box flexDirection="column" alignItems="center">
      <Panel title={dict.netTitle} width={panelW}>
        {loading && !report ? (
          <Text>
            <Text color={theme.accent ?? theme.primary}>
              <Spinner type="dots" />
            </Text>
            <Text color={theme.gray} dimColor={theme.dimSecondary}>{` ${dict.netChecking}`}</Text>
          </Text>
        ) : report ? (
          <>
            <Text color={theme.gray} dimColor={theme.dimSecondary}>
              {dict.netGlobalLabel}
            </Text>
            <Text color={theme.primary} bold>
              {`  ${truncate(formatProbe(report.global, revealIp), innerW - 2)}`}
            </Text>
            <Text> </Text>
            <Text color={theme.gray} dimColor={theme.dimSecondary}>
              {dict.netRuLabel}
            </Text>
            <Text color={theme.primary} bold>
              {`  ${truncate(formatProbe(report.ru, revealIp), innerW - 2)}`}
            </Text>
            <Text> </Text>
            <Text color={theme.gray} dimColor={theme.dimSecondary}>
              {dict.netReachLabel}
            </Text>
            <Text>
              {'  '}
              {report.reachability.map((item, idx) => (
                <Text key={item.key}>
                  {idx > 0 ? <Text color={theme.gray}>{'   '}</Text> : null}
                  <Text color={item.ok ? theme.ok : theme.err}>{item.ok ? '●' : theme.icons.err}</Text>
                  <Text color={theme.primary}>{` ${item.label}`}</Text>
                  <Text color={theme.gray} dimColor={theme.dimSecondary}>
                    {item.ok ? ` ${item.latencyMs}ms` : ' err'}
                  </Text>
                </Text>
              ))}
            </Text>
            <Text> </Text>
            <Text color={theme.gray} dimColor={theme.dimSecondary}>
              {`${dict.netProxyLabel}: ${config.proxy ? config.proxy : dict.proxyOff}  ·  ${dict.netBypassLabel}: ${config.bypassRuProxy ? dict.onLabel : dict.offLabel}`}
            </Text>
            <Text> </Text>
            {summary ? (
              <>
                <Text color={verdictColor} bold>
                  {`${verdictGlyph} ${truncate(summary.title, innerW - 2)}`}
                </Text>
                {wrapText(summary.tip, innerW - 2).map((line, i) => (
                  <Text key={i} color={theme.gray} dimColor={theme.dimSecondary}>
                    {`  ${line}`}
                  </Text>
                ))}
              </>
            ) : null}
            <Text> </Text>
            <Text color={theme.gray} dimColor={theme.dimSecondary}>
              {`${revealIp ? dict.netMaskOff : dict.netMaskOn}${loading ? `  ·  ${dict.netChecking}` : ''}`}
            </Text>
          </>
        ) : (
          <Text color={theme.err}>{dict.netVerdictUnavailable}</Text>
        )}
      </Panel>
    </Box>
  )
}

export function NetworkPanel({
  report,
  loading,
  config,
  dict,
  width,
  onRefresh,
  onOpenSettings,
  onBack,
}: {
  report: NetworkReport | null
  loading: boolean
  config: AppConfig
  dict: Strings
  width: number
  onRefresh: () => void
  onOpenSettings: () => void
  onBack: () => void
}) {
  const [revealIp, setRevealIp] = useState(false)

  useInput(
    (input, key) => {
      if (key.escape || key.return) {
        onBack()
      } else if (isHotkey(input, 'r')) {
        onRefresh()
      } else if (isHotkey(input, 'v')) {
        setRevealIp(prev => !prev)
      } else if (isHotkey(input, 's')) {
        onOpenSettings()
      }
    },
    {isActive: Boolean(process.stdin.isTTY)},
  )

  return (
    <NetworkPanelView
      report={report}
      loading={loading}
      revealIp={revealIp}
      config={config}
      dict={dict}
      width={width}
    />
  )
}

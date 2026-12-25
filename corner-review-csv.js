// Only numbers and fixed headings are serialized. Omit unavailable telemetry.
const value=(raw,digits=3)=>Number.isFinite(raw)?Number(raw.toFixed(digits)):''
const speed=raw=>value(raw*3.6,2)
const percent=raw=>value(raw*100,2)
export function cornerReviewCsv(rows){
  const header=['圈次','区段开始 (m)','区段结束 (m)','区段持续 (s)','峰值位置 (m)','峰值时车速 (km/h)','最低车速 (km/h)',
    '峰值时前轴横向利用率 (%)','峰值时后轴横向利用率 (%)','前轴最高利用率 (%)','后轴最高利用率 (%)',
    '前轴达到90% (s)','后轴达到90% (s)','两轴同时达到90% (s)','带刹 (s)','最高制动 (%)','辅助制动 (s)','滑行 (s)',
    '首次松刹 (m)','首次重新给油 (m)','同点位置 (m)','上一圈车速 (km/h)','此圈车速 (km/h)','上一圈油门 (%)','此圈油门 (%)',
    '上一圈制动 (%)','此圈制动 (%)','同段开始 (m)','同段结束 (m)','上一圈同段 (s)','此圈同段 (s)','同段用时差 此圈减上圈 (s)']
  const lines=[header.join(',')]
  for(const row of rows){
    const p=row.pedals,c=row.comparison,t=row.interval
    lines.push([value(row.lap),value(row.startStation),value(row.endStation),value(row.seconds),value(row.station),speed(row.speed),speed(row.minSpeed),
      percent(row.front),percent(row.rear),percent(row.frontPeak),percent(row.rearPeak),value(row.frontTime),value(row.rearTime),value(row.bothTime),
      value(p?.brakingTime),percent(p?.peakBrake),value(p?.assistTime),value(p?.coastTime),value(p?.releaseStation),value(p?.driveStation),
      value(c?.station),speed(c?.reference),speed(c?.current),value(c?.previousThrottle),value(c?.throttle),value(c?.previousBrake),value(c?.brake),
      value(t?.start),value(t?.end),value(t?.previous,6),value(t?.current,6),value(t?.current-t?.previous,6)].join(','))
  }
  return '\ufeff'+lines.join('\r\n')
}

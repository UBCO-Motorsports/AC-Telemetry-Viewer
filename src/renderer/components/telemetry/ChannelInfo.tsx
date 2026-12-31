import { memo, useRef } from 'react'
import type { InputName, Run } from '../../../telemetry/model'
import { ColourIndicator, IconButton, PanelHeader } from '../ui'
import type { Channel } from './channels'

const inputLabels: Record<InputName, string> = {
  speed: 'Speed (km/h)', time: 'Elapsed time (s)', distance: 'Distance (m)',
  throttle: 'Throttle (%)', brake: 'Brake (%)',
  tireTemp: 'Tire temperature (°C)', brakeTemp: 'Brake temperature (°C)', suspensionLoad: 'Suspension load (N)'
}

const formats = {
  standalone: 'Assetto Corsa Recorder',
  logger: 'Logger export',
  legacy: 'Telemetry Tool export'
}

function Source({ channel, run, reference = false }: { channel: Channel; run: Run; reference?: boolean }) {
  const { format, inputs, synthetic } = run.recording
  const direct = format === 'standalone' && !synthetic && inputs[channel.inputs[0]]
  return (
    <article>
      <h2>
        <ColourIndicator reference={reference} />
        {reference ? 'Reference' : 'Active run'} · {synthetic ? 'Synthetic data' : formats[format]}
      </h2>
      {channel.inputs.map((key) => {
        const input = inputs[key]
        return (
          <p key={key}>
            {inputLabels[key]} {input ? (
              <>from <code>{input.column}</code>{input.scale !== 1 && <> × {input.scale}</>}</>
            ) : 'is missing from this recording.'}
          </p>
        )
      })}
      {direct && channel.metric && <p>Four-wheel mean of AC {channel.metric === 'suspensionLoad'
        ? 'wheel load (a proxy for suspension load, not spring force)' : channel.metric === 'tireTemp'
          ? 'tire core temperatures' : 'brake temperatures'}.</p>}
      {direct && channel.id === 'speed' && <p>The Recorder saves the speed reported by Assetto Corsa directly in km/h.</p>}
      {direct && (channel.id === 'throttle' || channel.id === 'brake') && (
        <p>The Recorder converts the Assetto Corsa input to a percentage before saving it.</p>
      )}
      {direct && channel.id === 'throttle' && <code>Throttle (%) = gas_raw × 100</code>}
      {direct && channel.id === 'brake' && <code>Brake (%) = brake_raw × 100</code>}
      {channel.comparisonOnly && <p>Timing basis · {run.timing}</p>}
    </article>
  )
}

export const ChannelInfo = memo(function ChannelInfo({ channel, run, reference }: { channel: Channel; run: Run; reference?: Run }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = channel.label + ' (' + channel.unit + ')'
  return (
    <>
      <IconButton
        icon="info"
        label={'About ' + channel.label}
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      />
      <dialog ref={dialog} className="channelInfo" aria-label={title}>
        <PanelHeader title={title}>
          <IconButton icon="close" label="Close channel information" onClick={() => dialog.current?.close()} />
        </PanelHeader>
        <article>
          <h2>{channel.formula ? 'Calculated by the viewer' : 'Recorded channel'}</h2>
          <p>{channel.description}</p>
          {channel.formula && <code className="formula">{channel.formula}</code>}
          {channel.id === 'longitudinal_g' && (
            <p>v is speed in km/h and t is time in seconds. The indices i and i+1 are consecutive samples.
              Dividing by 3.6 converts speed to m/s. One g is 9.80665 m/s².</p>
          )}
          {channel.id === 'kinetic_energy' && (
            <p>v is speed in km/h. Divide by 3.6 to get m/s, then divide the energy per kilogram by 1,000 to get kJ/kg.</p>
          )}
          {reference && <p>{channel.math
            ? 'Each run uses its own original samples. Calculated values are unavailable between samples.'
            : run.native ? 'Samples are matched by elapsed time. Gaps stay blank.'
            : 'The viewer linearly interpolates between valid samples to match distances. It leaves gaps where data is missing.'}</p>}
        </article>
        <Source {...{ channel, run }} />
        {reference && <Source channel={channel} run={reference} reference />}
      </dialog>
    </>
  )
})

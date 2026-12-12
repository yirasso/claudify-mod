import type { ClientModule } from 'claude-code'

/**
 * A clear area that tells the hooks of a left click (`ui.message`). It lies over the mascot in place of a Button, which
 * the desktop app always draws a highlight on under the pointer. It listens for no keys: a click would then take them
 * from the prompt.
 */
const Press: ClientModule<null> = (_props, surface) => {
  const { Box } = surface.elements
  surface.onPointer(e => {
    if (e.type === 'down' && e.button === 'left') surface.post('press')
  })
  return <Box width="100%" height="100%" />
}

export default Press

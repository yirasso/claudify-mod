// The game's pixel art: drawings in letters, one to a pixel, turned into the few rectangles that cover them.

export const COLORS: Record<string, string> = {
  c: '#D97757', l: '#EC9C7F', s: '#B8593C', p: '#F4A79B', k: '#2A1C18', w: '#FFFFFF',
  r: '#E0544A', g: '#8f8d87', b: '#4a90e2', t: '#3F6DB5', n: '#8A5A33', y: '#F0B93A', u: '#8AB8F0', o: '#E8804A',
  e: '#5DAA68', f: '#8CCB94', d: '#3E7F49', j: '#F7D37E', z: '#C08F1F', m: '#E9C48A', a: '#C4C2BB', v: '#9B72D0',
}
type Rect = { x: number; y: number; w: number; h: number; color: string }
export type Sprite = { w: number; h: number; rects: Rect[] }

/** A drawing in letters (COLORS), as the fewest rectangles a simple sweep finds: each one is a Box in every frame. */
function sprite(lines: readonly string[]): Sprite {
  const w = Math.max(...lines.map(l => l.length))
  const left = lines.map(l => [...l.padEnd(w, '.')])
  const rects: Rect[] = []
  left.forEach((line, y) =>
    line.forEach((_, x) => {
      const letter = left[y]![x]!
      if (letter === '.') return
      let rw = 1
      while (left[y]![x + rw] === letter) rw++
      let rh = 1
      while (left[y + rh]?.slice(x, x + rw).every(c => c === letter)) rh++
      for (let i = 0; i < rh; i++) left[y + i]!.fill('.', x, x + rw)
      rects.push({ x, y, w: rw, h: rh, color: COLORS[letter]! })
    }),
  )
  return { w, h: lines.length, rects }
}

const TOP = ['....cccccccccccccc....', '..cclllllllccccccccc..', '.cclllccccccccccccccs.']
const EYES = ['ccllccccckkccccckkcccs', 'cclccccckwwkccckwwkccs', 'cccccccckwwkccckwwkccs', 'cccccccckkkkccckkkkccs', 'ccccccccckkccccckkcccs']
const SHUT = ['ccllcccccccccccccccccs', 'cclccccccccccccccccccs', 'cccccccckcckccckcckccs', 'ccccccccckkccccckkcccs', 'cccccccccccccccccccccs']
const HAPPY = ['ccllcccccccccccccccccs', 'cclcccccckkccccckkcccs', 'cccccccckcckccckcckccs', 'cccccccccccccccccccccs', 'cccccccccccccccccccccs']
const HURT = ['ccllccckcckccckcckcccs', 'cclccccckkccccckkccccs', 'ccccccckcckccckcckcccs', 'cccccccccccccccccccccs', 'cccccccccccccccccccccs']
const FACE = [
  'cccccpppcccckcckcpppcs', 'cccccpppccccckkccpppcs', 'cccccccccccccccccccccs',
  '.ccccccccccccccccccss.', '.ssssssssssssssssssss.', '...ssssssssssssssss...',
]
const LEGS = ['...ccc..ccc.ccc..ccc..', '...ccc..ccc.ccc..ccc..', '...ccc..ccc.ccc..ccc..', '...sss..sss.sss..sss..']
const mascot = (eyes: readonly string[]): Sprite => sprite([...TOP, ...eyes, ...FACE, ...LEGS])
export const IDLE = mascot(EYES)
export const BLINK = mascot(SHUT)
export const PLAYING = mascot(HAPPY)
export const DOWN = mascot(HURT)
/** The same mascot in another color: its letters for the body, the light and the shadow. */
const tinted = (c: string, l: string, s: string): Sprite =>
  sprite([...TOP, ...EYES, ...FACE, ...LEGS].map(line => line.replace(/[cls]/g, part => (part === 'c' ? c : part === 'l' ? l : s))))
export const RIVAL = tinted('b', 'u', 't')
/** The three that clap first. */
export const CLAPPERS = [RIVAL, tinted('e', 'f', 'd'), tinted('y', 'j', 'z')]
/** Held across the mascot, from this far into it. */
export const GUITAR = sprite([
  '.......................yy.', '......................yyyy', '....................nnyy..', '..................nnn.....', '..bbbb..bbb.....nnn.......', '.bbbbbbbbbbb..nnn.........',
  '.bbwbbkkbbbbnnn...........', '.bbwbbkkbbbnn.............', '.bbwbbbbbbbt..............', '.bbbbbbbbbbt..............', '..ttt..tttt...............',
])
export const GUITAR_AT = { x: 2, y: 7 }
export const CLAW = sprite(['lll', 'lls', 'ss.'])

/** A note, its head's middle at 3 by 7, in each string's color. */
export const HEAD = { x: 3, y: 7 }
export const NOTES = ['#E0544A', '#E8804A', '#F0B93A', '#8DBB4E', '#4fae5b', '#3FA9A5', '#4a90e2', '#9B72D0'].map(color => {
  COLORS.x = color
  return sprite(['.....xx.', '.....xxx', '.....x.x', '.....x..', '.....x..', '.xxxxx..', 'xwwxxx..', 'xxxxxx..', '.xxxx...'])
})
export const POT = sprite(['.nnnnn.', '..ooo..', '.ooooo.', 'ooooooo', 'ooooooo', 'ooooooo', '.ooooo.', '..nnn..'])
export const BALL = sprite(['.yy.', 'ywyy', 'yyyy', '.yy.'])
export const RACKET = sprite(['.rrr.', 'rwwwr', 'rwwwr', 'rwwwr', '.rrr.', '..n..', '..n..', '..n..'])
const bird = (beak: readonly [string, string, string]): Sprite => sprite([
  '.....yyyy...', '....yyyyyy..', beak[0] + 'ykyyyy..', beak[1] + 'yyyyyy..', beak[2] + 'yyyyyyy.', '....yyooyyyy', '....yyyooyy.', '.....yyyyy..', '......n.n...', '......n.n...',
])
export const QUIET = bird(['....', '..oo', '....'])
export const SINGING = bird(['.oo.', '....', '.oo.'])
const SPEAKER = ['...g', '..gg', 'gggg', 'gggg', 'gggg', '..gg', '...g']
const join = (right: readonly string[]): Sprite => sprite(SPEAKER.map((line, y) => line + right[y]))
export const LOUD = join(['...g.', '.g..g', '..g.g', '..g.g', '..g.g', '.g..g', '...g.'])
export const MUTED = join(['.....', '.r..r', '..rr.', '..rr.', '..rr.', '.r..r', '.....'])
export const CROSS = sprite(['g.....g', '.g...g.', '..g.g..', '...g...', '..g.g..', '.g...g.', 'g.....g'])
/** Rolling: the same barrel, a quarter turn on. */
export const BARRELS = [
  sprite(['..nnnnn..', '.nnokonn.', 'nnnokonnn', 'nnnokonnn', 'nnnokonnn', 'nnnokonnn', 'nnnokonnn', '.nnokonn.', '..nnnnn..']),
  sprite(['..nnnnn..', '.nnnnnnn.', 'nnnnnnnnn', 'ooooooooo', 'kkkkkkkkk', 'ooooooooo', 'nnnnnnnnn', '.nnnnnnn.', '..nnnnn..']),
]
export const MOLE = sprite(['...nnnnnn...', '..nnnnnnnn..', '.nnnnnnnnnn.', '.nnkknnkknn.', '.nnkwnnkwnn.', '.nnnnppnnnn.', '.nnmmkkmmnn.', '.nnmwwwwmnn.', '.nnmmmmmmnn.', '.nnnnnnnnnn.', '.nnnnnnnnnn.', '.nnnnnnnnnn.'])
export const BONKED = sprite(['..y...y...y.', '.yyy.yyy.yyy', '............', '.nnnnnnnnnn.', 'nnkknnnnkknn', 'nnnnnkknnnnn'])
export const MALLET = sprite(['rrrrrrrr', 'rwrrrrwr', 'rrrrrrrr', 'rrrrrrrr', '...nn...', '...nn...', '...nn...', '...nn...', '...nn...'])
export const PLANE = sprite(['............rr..', '............rrr.', '...uuuu....rrrr.', '.rrrrrrrrrrrrrr.', 'wrrrrrrrrrrrrr..', '.rrrrwwwwwrrr...', '....wwwww.......'])
export const CAMERA = sprite(['..kkk....', 'ggggggggg', 'gggkkkgrg', 'ggkuwukgg', 'ggkuuukgg', 'gggkkkggg', 'ggggggggg'])
export const PAN = sprite(['gggggggggggggg.......', '.ggggggggggggnnnnnnnn'])
/** In the air: one side up, then the other. */
export const PANCAKES = [sprite(['.mmmmmmmmmm.', 'oooooooooooo', '.nnnnnnnnnn.']), sprite(['.nnnnnnnnnn.', 'oooooooooooo', '.mmmmmmmmmm.'])]
export const ROCKET = sprite(['....r....', '...rrr...', '..aaaaa..', '..aaaaa..', '.aauuuaa.', '.aaubuaa.', '.aauuuaa.', '.aaaaaaa.', '.aaaaaaa.', '.aaaaaaa.', '.aaaaaaa.', 'rraaaaarr', 'rraaaaarr', 'rrgggggrr', 'r.......r'])
/** Over the one that is the player. */
export const ARROW = sprite(['..rrr..', '..rrr..', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'])
export const STAR = sprite(['...y...', '...y...', 'yyyyyyy', '.yywyy.', '..yyy..', '.yy.yy.', '.y...y.'])
export const LETTER = sprite(['aaaaaaaaaaaa', 'agaaaaaaaaga', 'aagaaaaaagaa', 'aaagaaaagaaa', 'aaaaggggaaaa', 'aaaaaaaaaaaa', 'aaaaaaaaaaaa'])
export const STAMPED = sprite(['aaaaaaaaaaaa', 'agaarrrraaga', 'aagrraarraaa', 'aaaraaaaraaa', 'aaarraarraaa', 'aaaarrrraaaa', 'aaaaaaaaaaaa'])
export const STAMPER = sprite(['..nnn..', '..nnn..', '...n...', '...n...', '.nnnnn.', 'rrrrrrr'])
export const FISH = sprite(['...ooooo...o', '..ooooooo.oo', '.okoooooooo.', 'oooooooooooo', '..ooooooo.oo', '...ooooo...o'])
export const FROG = sprite([
  '..eee....eee....', '.ewwke..ewwke...', '.ewwke..ewwke...', 'eeeeeeeeeeeeee..', 'eeeeeeeeeeeeeee.', 'kkkkkkkkkkkkeeee', 'fffffffffffeeeee', '.ffffffffffeeeee', '..ffffffffeeeeed', '.eee.eeeeeeeeddd', 'eeeee.eeee.ddddd',
].map(line => [...line.padEnd(16, '.')].reverse().join('')))
export const FLIES = [sprite(['uu...uu', '.uu.uu.', '..vvv..', '.vvvvv.', 'wkvvvvv', '.vvvvv.']), sprite(['.......', 'uuu.uuu', '..vvv..', '.vvvvv.', 'wkvvvvv', '.vvvvv.'])]
export const FLAME = sprite(['.yyyyy.', '.ywwwy.', '.oyyyo.', '..ooo..', '...r...'])

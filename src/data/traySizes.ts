import type { ModelId } from '../table3d/models'

/**
 * What the instruments take up on the table, lying along x: from the handle's end to the tip, and
 * half the width (cm). The same as the models' own boxes, which a test makes sure of.
 */
export const FOOTPRINT: Record<ModelId, [back: number, tip: number, half: number]> = {
  scalpel3: [-7.8, 7.8, 0.8], scalpel4: [-9, 9, 0.8], mayoCurved: [-12.2, 5, 2.7], mayoStraight: [-12.2, 5, 2.7], metz: [-15.2, 3.9, 2.7],
  tissue: [-7.3, 7.3, 0.8], dressing: [-7.3, 7.3, 0.8], adson: [-6, 6, 1], debakey: [-10, 10, 0.8],
  mosquito: [-9.4, 2.8, 2.2], kelly: [-11.1, 4, 2.5], kocher: [-12.5, 4.6, 2.5], allis: [-11, 4.4, 2.4], babcock: [-11.2, 4.5, 2.4], needle: [-14.1, 2.3, 2.6], towel: [-7.9, 3.2, 2.2],
  army: [-10.8, 10.8, 1.1], richardson: [-13, 10.6, 1.9], deaver: [-13.4, 10, 3.4], balfour: [-7.8, 10.4, 9.8], yankauer: [-12, 11.8, 0.9], poole: [-12.8, 11.6, 0.9], lap: [-4.8, 4.9, 4.7],
}

/** Small ones and the first cut on the Mayo stand, the rest behind: after the lists of JOMI 564 and the Army course (see TRAY_SOURCES) */
export const SAMPLE: Record<'mayo' | 'back', ModelId[][]> = {
  mayo: [['scalpel3', 'adson', 'metz', 'mayoStraight', 'kelly', 'allis', 'army', 'lap']],
  back: [
    ['yankauer', 'poole', 'richardson', 'balfour', 'deaver'],
    ['mosquito', 'kocher', 'babcock', 'needle', 'mayoCurved', 'towel', 'tissue', 'dressing', 'debakey', 'scalpel4'],
  ],
}

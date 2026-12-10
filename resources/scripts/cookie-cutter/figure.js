/*
 * Articulated pictogram-style figures (male and female) for side and front view.
 *
 * A figure is built in its own local frame: the legs start at y = 0, y points down
 * and the figure stands about 370 units tall. Every joint angle in `pose` is an
 * offset in degrees from the rest pose, so a pose of all zeros is the rest pose.
 * The female rig shares the skeleton and adds bust geometry and waist/hip tuning.
 */

import { circleRing, strokeLines, union } from './geometry.js';

// Joints exposed as sliders and drag handles, in the order shown in the UI.
export const JOINTS = [
    { key: 'waist', label: 'Lower back', min: -75, max: 75 },
    { key: 'neck', label: 'Head tilt', min: -50, max: 50 },
    { key: 'lShoulder', label: 'L shoulder', min: -180, max: 180 },
    { key: 'lElbow', label: 'L elbow', min: -160, max: 160 },
    { key: 'rShoulder', label: 'R shoulder', min: -180, max: 180 },
    { key: 'rElbow', label: 'R elbow', min: -160, max: 160 },
    { key: 'lHip', label: 'L hip', min: -130, max: 130 },
    { key: 'lKnee', label: 'L knee', min: -160, max: 160 },
    { key: 'rHip', label: 'R hip', min: -130, max: 130 },
    { key: 'rKnee', label: 'R knee', min: -160, max: 160 },
];

export function restPose() {
    return Object.fromEntries(JOINTS.map((j) => [j.key, 0]));
}

/*
 * Pictogram proportions: a round head, a straight torso with near-square shoulders,
 * arms that leave the shoulder corners, and two straight legs side by side. Lengths
 * are fixed; widths follow the limb thickness slider (`limb`), so a thicker limb also
 * widens the torso that the legs hang from.
 *
 * Angles are degrees with 0 = +x and 90 = straight down. Arm rest angles are relative
 * to the spine, leg rest angles absolute. In side view the figure faces +x; "L" is the
 * far limb and "R" the near one.
 */
const LEN = {
    headR: 44,
    torso: 122, // lower-back pivot → top of the shoulders
    upperArm: 50,
    foreArm: 48,
    thigh: 64,
    shin: 62,
};

// Per-figure proportion multipliers (1 = default), set by the Proportions sliders.
export const PROPORTIONS = [
    { key: 'torsoLen', label: 'Torso length', min: 0.6, max: 1.8 },
    { key: 'armLen', label: 'Arm length', min: 0.5, max: 1.8 },
    { key: 'legLen', label: 'Leg length', min: 0.4, max: 2 },
    { key: 'headSize', label: 'Head size', min: 0.6, max: 1.6 },
];

function lengths(figure) {
    const k = (key) => figure[key] ?? 1;
    return {
        headR: LEN.headR * k('headSize'),
        torso: LEN.torso * k('torsoLen'),
        upperArm: LEN.upperArm * k('armLen'),
        foreArm: LEN.foreArm * k('armLen'),
        thigh: LEN.thigh * k('legLen'),
        shin: LEN.shin * k('legLen'),
    };
}

const REST = {
    front: { lArm: 205, rArm: 155, lFore: 0, rFore: 0, lLeg: 0, rLeg: 0 },
    side: { lArm: 186, rArm: 168, lFore: 0, rFore: -18, lLeg: 6, rLeg: -6 },
};

const rad = (deg) => (deg * Math.PI) / 180;
const dir = (deg) => [Math.cos(rad(deg)), Math.sin(rad(deg))];
const add = (p, v, k = 1) => [p[0] + v[0] * k, p[1] + v[1] * k];

/*
 * Widths for one view. Legs start at y = 0: side by side (with a small gap) in front
 * view, at one point in profile. The hip joint is a circle that just spans them, and
 * the lower back pivots around its centre.
 */
function widths(view, limb, figure) {
    const female = figure.kind === 'female';
    const hipK = female && view === 'front' ? figure.hips ?? 1.1 : 1;
    const waistK = female && view === 'front' ? figure.waist ?? 0.82 : 1;
    const armR = limb / 2;
    const legR = limb * 0.58;
    const frontR = legR * 2.3; // hip radius of an untuned front view
    if (view === 'front') {
        const hipX = legR * 1.3 * hipK; // leg centres
        const hipR = hipX + legR;
        return { armR, legR, hipX, hipR, pivotY: -frontR * 0.6, shoulderHalf: frontR, waistHalf: frontR * waistK };
    }
    const hipR = legR * 1.15;
    return { armR, legR, hipX: 0, hipR, pivotY: 0, shoulderHalf: hipR, waistHalf: hipR };
}

/*
 * Forward kinematics: every joint position plus the absolute angle of each bone,
 * which the drag handles need to turn a mouse position back into a pose value.
 */
function solve(view, pose, w) {
    const rest = REST[view];
    const hip = [0, w.pivotY];
    const spineAbs = -90 + pose.waist;
    const sd = dir(spineAbs);
    const perp = [-sd[1], sd[0]]; // points to +x when the spine is upright
    const along = (s, t = 0) => add(add(hip, sd, s), perp, t);
    const chest = along(w.len.torso);

    const headAbs = spineAbs + pose.neck;
    const head = add(chest, dir(headAbs), w.len.headR - 6 * Math.min(1, w.len.headR / LEN.headR)); // slight overlap so it stays attached

    // Arms leave the top corners: flush with the shoulder line and, in front, the sides.
    const sx = view === 'front' ? w.shoulderHalf - w.armR : 0;
    const lShoulder = along(w.len.torso - w.armR, -sx);
    const rShoulder = along(w.len.torso - w.armR, sx);
    const lUpperAbs = spineAbs + rest.lArm + pose.lShoulder;
    const rUpperAbs = spineAbs + rest.rArm + pose.rShoulder;
    const lElbow = add(lShoulder, dir(lUpperAbs), w.len.upperArm);
    const rElbow = add(rShoulder, dir(rUpperAbs), w.len.upperArm);
    const lForeAbs = lUpperAbs + rest.lFore + pose.lElbow;
    const rForeAbs = rUpperAbs + rest.rFore + pose.rElbow;
    const lHand = add(lElbow, dir(lForeAbs), w.len.foreArm);
    const rHand = add(rElbow, dir(rForeAbs), w.len.foreArm);

    const lHip = [-w.hipX, 0];
    const rHip = [w.hipX, 0];
    const lThighAbs = 90 + rest.lLeg + pose.lHip;
    const rThighAbs = 90 + rest.rLeg + pose.rHip;
    const lKnee = add(lHip, dir(lThighAbs), w.len.thigh);
    const rKnee = add(rHip, dir(rThighAbs), w.len.thigh);
    const lShinAbs = lThighAbs + pose.lKnee;
    const rShinAbs = rThighAbs + pose.rKnee;
    const lAnkle = add(lKnee, dir(lShinAbs), w.len.shin);
    const rAnkle = add(rKnee, dir(rShinAbs), w.len.shin);

    return {
        hip, along, chest, head, sd, perp, spineAbs, headAbs,
        lShoulder, rShoulder, lElbow, rElbow, lHand, rHand,
        lHip, rHip, lKnee, rKnee, lAnkle, rAnkle,
        lUpperAbs, rUpperAbs, lForeAbs, rForeAbs, lThighAbs, rThighAbs, lShinAbs, rShinAbs,
    };
}

/*
 * Torso in two parts that always join smoothly:
 *  - the hip joint: a circle around the pivot that just spans the legs, plus a filler
 *    down to where the legs start so there is no notch between hip and legs,
 *  - the back: a block with near-square shoulders whose bottom is a half circle on
 *    the same pivot with the hip's radius. Its sides ease from the hips in to the
 *    waist and out to the shoulders (straight on the male).
 * The back's bottom matches the hip circle and is centred on the pivot, so bending
 * swings it around inside the hip and legs: no corner, no bulge.
 */
function torso(j, w) {
    const pt = j.along;
    const rc = w.armR * 0.6; // shoulder corner radius
    const top = w.len.torso - rc;
    const waistAt = w.len.torso * 0.45;
    // Half-width of the back at height s, with zero slope at hip, waist and shoulder.
    const ease = (a, b, t) => a + (b - a) * (1 - Math.cos(Math.PI * t)) / 2;
    const half = (s) => (s < waistAt
        ? ease(w.hipR, w.waistHalf, s / waistAt)
        : ease(w.waistHalf, w.shoulderHalf, (s - waistAt) / (top - waistAt)));
    const back = [];
    for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * Math.PI;
        back.push(pt(-Math.sin(a) * w.hipR, Math.cos(a) * w.hipR));
    }
    for (let i = 1; i < 16; i++) back.push(pt((top * i) / 16, -half((top * i) / 16)));
    const sh = w.shoulderHalf;
    for (const [cs, ct, from] of [[top, -sh + rc, 180], [top, sh - rc, 90]]) {
        for (let i = 0; i <= 8; i++) {
            const a = ((from - i * 11.25) * Math.PI) / 180;
            back.push(pt(cs + Math.sin(a) * rc, ct + Math.cos(a) * rc));
        }
    }
    for (let i = 15; i > 0; i--) back.push(pt((top * i) / 16, half((top * i) / 16)));
    const filler = [[-w.hipR, w.pivotY], [w.hipR, w.pivotY], [w.hipR, 0], [-w.hipR, 0]];
    return union([back, filler, circleRing(j.hip[0], j.hip[1], w.hipR, 64)]);
}

/*
 * Builds a figure in local coordinates (legs start at y = 0).
 * Returns { rings, bones, handles } where rings are solid outlines (already merged),
 * bones are skeleton segments for the guide overlay, and handles are draggable joints:
 * { param, pos, pivot, base } — dragging `pos` around `pivot` sets pose[param] to
 * (mouse angle − base).
 */
export function buildFigure(figure, view, limb) {
    const pose = { ...restPose(), ...(figure.poses?.[view] || {}) };
    const w = { ...widths(view, limb, figure), len: lengths(figure) };
    const j = solve(view, pose, w);
    const parts = [...torso(j, w)];

    // Bust: bumps at the sides in front view, one forward bump in profile. The slider
    // scales both the bump size and how far it sticks out past the torso.
    if (figure.kind === 'female') {
        const b = figure.bust ?? 1;
        if (b > 0) {
            const s = w.len.torso * 0.64;
            const r = w.legR * (0.55 + 0.4 * b);
            const out = w.legR * (view === 'front' ? 0.3 : 0.75) * b; // past the torso side
            const t = w.shoulderHalf - r + out;
            if (view === 'front') {
                parts.push(circleRing(...j.along(s, -t), r));
                parts.push(circleRing(...j.along(s, t), r));
            } else {
                parts.push(circleRing(...j.along(s, t), r));
            }
        }
    }

    // Head on a short neck.
    parts.push(circleRing(j.head[0], j.head[1], w.len.headR, 64));
    parts.push(...strokeLines([[j.chest, j.head]], limb * 0.45, false));

    // Arms and legs: plain capsules with round ends.
    for (const side of ['l', 'r']) {
        parts.push(...strokeLines([[j[side + 'Shoulder'], j[side + 'Elbow'], j[side + 'Hand']]], w.armR, false));
        parts.push(...strokeLines([[j[side + 'Hip'], j[side + 'Knee'], j[side + 'Ankle']]], w.legR, false));
    }

    // Keep gaps the limbs enclose (an arm touching the body), so big ones can stay open.
    const rings = union(parts, { keepHoles: true, solid: true });

    const bones = [
        [j.hip, j.chest], [j.chest, j.head],
        [j.lShoulder, j.lElbow], [j.lElbow, j.lHand], [j.rShoulder, j.rElbow], [j.rElbow, j.rHand],
        [j.hip, j.lHip], [j.hip, j.rHip],
        [j.lHip, j.lKnee], [j.lKnee, j.lAnkle], [j.rHip, j.rKnee], [j.rKnee, j.rAnkle],
    ];
    if (view === 'front') bones.push([j.lShoulder, j.rShoulder]);

    const h = (param, pos, pivot, abs) => ({ param, pos, pivot, base: abs - pose[param] });
    const handles = [
        h('waist', j.chest, j.hip, j.spineAbs),
        h('neck', j.head, j.chest, j.headAbs),
        h('lShoulder', j.lElbow, j.lShoulder, j.lUpperAbs),
        h('lElbow', j.lHand, j.lElbow, j.lForeAbs),
        h('rShoulder', j.rElbow, j.rShoulder, j.rUpperAbs),
        h('rElbow', j.rHand, j.rElbow, j.rForeAbs),
        h('lHip', j.lKnee, j.lHip, j.lThighAbs),
        h('lKnee', j.lAnkle, j.lKnee, j.lShinAbs),
        h('rHip', j.rKnee, j.rHip, j.rThighAbs),
        h('rKnee', j.rAnkle, j.rKnee, j.rShinAbs),
    ];

    return { rings, bones, handles };
}

// Wraps an angle into −180…180.
export function wrapAngle(a) {
    return ((((a + 180) % 360) + 360) % 360) - 180;
}

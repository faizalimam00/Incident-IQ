import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/*
 * The hero object: an incident going off, and the impact travelling outward.
 *
 *   core        a fractured mass at the centre — the failing service. It
 *               throbs, and the fracture glows hotter as pressure builds.
 *   shockwaves  rings that spawn at the core and expand past the edge of the
 *               frame. This is the "impact" the whole page is about.
 *   responders  a ring of nodes. Each one ignites the moment a shockwave
 *               reaches its radius, then cools — so you can literally watch
 *               the alert propagate outward to the people on call.
 *   debris      shards thrown off the core, drifting and tumbling.
 *
 * `slide` re-poses and re-times the rig as the hero carousel advances:
 * detect (slow, one wave), escalate (fast, urgent), resolve (settling, and
 * the responder nodes latch to the resolved green instead of red).
 */

const CORE = new THREE.Color('#dc2626');
const CORE_HOT = new THREE.Color('#ef4444');
const SETTLED = new THREE.Color('#047857');
const IDLE = new THREE.Color('#c4c4ca');

const WAVE_COUNT = 3;
const RESPONDER_COUNT = 9;
const DEBRIS_COUNT = 26;
const WAVE_MAX_RADIUS = 5.4;
const RESPONDER_RADIUS = 3.05;

/** Deterministic PRNG (mulberry32) — a fixed seed keeps the rig stable. */
function seededRandom(seed) {
    let state = seed;
    return () => {
        state |= 0;
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Per-slide tempo: how fast the impact repeats and how hard the core burns. */
const SLIDE_TEMPO = [
    { waveSpeed: 0.2, coreHeat: 0.9, settle: 0 },
    { waveSpeed: 0.42, coreHeat: 1.6, settle: 0 },
    { waveSpeed: 0.14, coreHeat: 0.45, settle: 1 },
];

/**
 * Normalised progress of wave `index` at `time`, in [0, 1). Shared by the ring
 * meshes and the responder ignition test so the two can never disagree about
 * where the wavefront actually is.
 */
function waveProgress(time, index, speed) {
    return ((time * speed + index / WAVE_COUNT) % 1);
}

/** A fractured mass: an icosahedron with its vertices pushed out of true. */
function useFracturedGeometry(radius, detail, amount, seed) {
    return useMemo(() => {
        const geometry = new THREE.IcosahedronGeometry(radius, detail);
        const random = seededRandom(seed);
        const position = geometry.attributes.position;
        const vertex = new THREE.Vector3();

        for (let i = 0; i < position.count; i += 1) {
            vertex.fromBufferAttribute(position, i);
            const push = 1 + (random() - 0.5) * amount;
            vertex.multiplyScalar(push);
            position.setXYZ(i, vertex.x, vertex.y, vertex.z);
        }

        position.needsUpdate = true;
        geometry.computeVertexNormals();
        return geometry;
    }, [radius, detail, amount, seed]);
}

function ImpactCore({ tempoRef }) {
    const shellRef = useRef(null);
    const fractureRef = useRef(null);
    const glowRef = useRef(null);

    const shell = useFracturedGeometry(1.02, 1, 0.42, 0x9a11);
    const fracture = useFracturedGeometry(0.86, 2, 0.3, 0x77c3);

    useFrame(({ clock }, delta) => {
        const tempo = tempoRef.current;
        const time = clock.elapsedTime;
        // Two beats at different rates give an irregular, organic throb rather
        // than a clean sine that reads as a loading spinner.
        const beat = Math.sin(time * 2.1) * 0.5 + Math.sin(time * 5.3) * 0.18;

        if (shellRef.current) {
            shellRef.current.rotation.x += delta * 0.09;
            shellRef.current.rotation.y -= delta * 0.13;
            shellRef.current.scale.setScalar(1 + beat * 0.035);
        }
        if (fractureRef.current) {
            fractureRef.current.rotation.x -= delta * 0.16;
            fractureRef.current.rotation.z += delta * 0.11;
            fractureRef.current.material.emissiveIntensity = tempo.coreHeat * (0.75 + beat * 0.5);
        }
        if (glowRef.current) {
            glowRef.current.material.opacity = 0.07 + (beat + 1) * 0.035 * tempo.coreHeat;
            glowRef.current.scale.setScalar(1.9 + beat * 0.1);
        }
    });

    return (
        <group>
            {/* Molten interior, visible through the gaps in the outer shell. */}
            <mesh ref={fractureRef} geometry={fracture}>
                <meshStandardMaterial
                    color="#450a0a"
                    emissive={CORE}
                    emissiveIntensity={1}
                    roughness={0.35}
                    metalness={0.4}
                />
            </mesh>

            {/* Cold outer shell, drawn as a wireframe so the mass reads as broken. */}
            <mesh ref={shellRef} geometry={shell}>
                <meshBasicMaterial color="#3f3f46" wireframe transparent opacity={0.5} />
            </mesh>

            <mesh ref={glowRef}>
                <sphereGeometry args={[1, 24, 24]} />
                <meshBasicMaterial
                    color={CORE}
                    transparent
                    opacity={0.1}
                    blending={THREE.AdditiveBlending}
                    depthWrite={false}
                />
            </mesh>
        </group>
    );
}

/** One expanding ring. Thin, additive, and gone by the time it leaves frame. */
function Shockwave({ index, tempoRef }) {
    const meshRef = useRef(null);

    useFrame(({ clock }) => {
        const mesh = meshRef.current;
        if (!mesh) return;

        const progress = waveProgress(clock.elapsedTime, index, tempoRef.current.waveSpeed);
        const radius = 0.6 + progress * WAVE_MAX_RADIUS;

        mesh.scale.setScalar(radius);
        // Sharp attack, long decay — the shape of an actual impact.
        mesh.material.opacity = (1 - progress) ** 2.1 * 0.7;
        mesh.rotation.z += 0.0016;
    });

    return (
        <mesh ref={meshRef} rotation={[Math.PI / 2.6, 0.18, 0]}>
            <torusGeometry args={[1, 0.006, 6, 128]} />
            <meshBasicMaterial
                color={CORE}
                transparent
                opacity={0}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
            />
        </mesh>
    );
}

/**
 * The responder ring. Each node ignites as a wavefront crosses its radius,
 * then cools — the alert reaching people, made literal.
 */
function ResponderRing({ tempoRef }) {
    const meshRef = useRef(null);
    const dummy = useMemo(() => new THREE.Object3D(), []);
    const color = useMemo(() => new THREE.Color(), []);

    const nodes = useMemo(() => {
        const random = seededRandom(0x4c0de);
        return Array.from({ length: RESPONDER_COUNT }, (_, i) => {
            const angle = (i / RESPONDER_COUNT) * Math.PI * 2 + random() * 0.16;
            const radius = RESPONDER_RADIUS + (random() - 0.5) * 0.55;
            return {
                angle,
                radius,
                position: new THREE.Vector3(
                    Math.cos(angle) * radius,
                    Math.sin(angle) * radius * 0.82,
                    (random() - 0.5) * 0.7,
                ),
                size: 0.1 + random() * 0.07,
                spin: random() * Math.PI,
            };
        });
    }, []);

    useLayoutEffect(() => {
        const mesh = meshRef.current;
        if (!mesh) return;
        nodes.forEach((node, index) => {
            dummy.position.copy(node.position);
            dummy.scale.setScalar(node.size);
            dummy.updateMatrix();
            mesh.setMatrixAt(index, dummy.matrix);
            mesh.setColorAt(index, IDLE);
        });
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }, [nodes, dummy]);

    useFrame(({ clock }) => {
        const mesh = meshRef.current;
        if (!mesh) return;
        const tempo = tempoRef.current;
        const time = clock.elapsedTime;

        // Where each wavefront currently is, so nodes can test against them.
        const fronts = Array.from({ length: WAVE_COUNT }, (_, i) =>
            0.6 + waveProgress(time, i, tempo.waveSpeed) * WAVE_MAX_RADIUS);

        nodes.forEach((node, index) => {
            // Closest approach of any wavefront to this node's radius.
            let nearest = Infinity;
            for (let i = 0; i < fronts.length; i += 1) {
                nearest = Math.min(nearest, Math.abs(fronts[i] - node.radius));
            }
            const hit = Math.max(0, 1 - nearest / 0.55);

            dummy.position.copy(node.position);
            dummy.scale.setScalar(node.size * (1 + hit * 0.85));
            dummy.rotation.set(node.spin + time * 0.4, node.spin + time * 0.3, 0);
            dummy.updateMatrix();
            mesh.setMatrixAt(index, dummy.matrix);

            // Nodes idle as cold steel and flare red when the front reaches
            // them. `settle` fades that flare into bone: acknowledged, and no
            // longer burning.
            color.copy(IDLE)
                .lerp(CORE_HOT, hit * (1 - tempo.settle))
                .lerp(SETTLED, tempo.settle);
            mesh.setColorAt(index, color);
        });

        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });

    return (
        <instancedMesh ref={meshRef} args={[undefined, undefined, RESPONDER_COUNT]}>
            <octahedronGeometry args={[1, 0]} />
            <meshStandardMaterial roughness={0.3} metalness={0.5} toneMapped={false} />
        </instancedMesh>
    );
}

/** Shards thrown off the core, tumbling outward and looping back. */
function Debris() {
    const meshRef = useRef(null);
    const dummy = useMemo(() => new THREE.Object3D(), []);

    const shards = useMemo(() => {
        const random = seededRandom(0xdeb715);
        return Array.from({ length: DEBRIS_COUNT }, () => {
            const angle = random() * Math.PI * 2;
            const tilt = (random() - 0.5) * 1.2;
            return {
                direction: new THREE.Vector3(Math.cos(angle), Math.sin(angle) * 0.85, tilt).normalize(),
                start: 1.2 + random() * 0.8,
                travel: 1.4 + random() * 2.6,
                speed: 0.06 + random() * 0.1,
                offset: random(),
                size: 0.035 + random() * 0.055,
                spin: random() * Math.PI * 2,
            };
        });
    }, []);

    useFrame(({ clock }) => {
        const mesh = meshRef.current;
        if (!mesh) return;
        const time = clock.elapsedTime;

        shards.forEach((shard, index) => {
            const progress = (time * shard.speed + shard.offset) % 1;
            const distance = shard.start + progress * shard.travel;

            dummy.position.copy(shard.direction).multiplyScalar(distance);
            dummy.scale.setScalar(shard.size * (1 - progress * 0.55));
            dummy.rotation.set(shard.spin + time * 0.7, shard.spin + time * 0.5, shard.spin);
            dummy.updateMatrix();
            mesh.setMatrixAt(index, dummy.matrix);
        });

        mesh.instanceMatrix.needsUpdate = true;
    });

    return (
        <instancedMesh ref={meshRef} args={[undefined, undefined, DEBRIS_COUNT]}>
            <tetrahedronGeometry args={[1, 0]} />
            <meshStandardMaterial color="#71717a" roughness={0.7} metalness={0.3} />
        </instancedMesh>
    );
}

function ImpactRig({ slide }) {
    const groupRef = useRef(null);
    // Shared mutable tempo. The ref object itself is handed to the children;
    // everyone reads `.current` inside useFrame, never during render, so the
    // slide transition stays a per-frame lerp with no re-renders at all.
    const tempoRef = useRef({ ...SLIDE_TEMPO[0] });

    const pose = useMemo(
        () => [
            { rotation: [0.06, 0.0], offset: [0, 0] },
            { rotation: [-0.26, 0.5], offset: [0.24, -0.1] },
            { rotation: [0.3, -0.42], offset: [-0.18, 0.12] },
        ],
        [],
    );

    useFrame(({ pointer }, delta) => {
        const group = groupRef.current;
        if (!group) return;

        const damp = 1 - 0.93 ** (delta * 60);
        const target = pose[slide % pose.length];
        const goal = SLIDE_TEMPO[slide % SLIDE_TEMPO.length];
        const tempo = tempoRef.current;

        // Ease the tempo between slides so the impact never snaps rhythm.
        tempo.waveSpeed = THREE.MathUtils.lerp(tempo.waveSpeed, goal.waveSpeed, damp * 0.4);
        tempo.coreHeat = THREE.MathUtils.lerp(tempo.coreHeat, goal.coreHeat, damp * 0.4);
        tempo.settle = THREE.MathUtils.lerp(tempo.settle, goal.settle, damp * 0.4);

        const scrollTilt = Math.min((window.scrollY || 0) / 1400, 1);

        group.rotation.x = THREE.MathUtils.lerp(
            group.rotation.x,
            target.rotation[0] - pointer.y * 0.1 + scrollTilt * 0.4,
            damp,
        );
        group.rotation.y = THREE.MathUtils.lerp(
            group.rotation.y,
            target.rotation[1] + pointer.x * 0.16 + scrollTilt * 0.5,
            damp,
        );
        group.position.x = THREE.MathUtils.lerp(group.position.x, target.offset[0], damp);
        group.position.y = THREE.MathUtils.lerp(group.position.y, target.offset[1], damp);
    });

    return (
        <group ref={groupRef}>
            <ImpactCore tempoRef={tempoRef} />
            {Array.from({ length: WAVE_COUNT }, (_, index) => (
                <Shockwave key={index} index={index} tempoRef={tempoRef} />
            ))}
            <ResponderRing tempoRef={tempoRef} />
            <Debris />
        </group>
    );
}

export default function CyberHeroScene({ slide = 0 }) {
    return (
        <Canvas
            camera={{ position: [0, 0, 8.4], fov: 42 }}
            dpr={[1, 1.6]}
            gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
        >
            <ambientLight intensity={0.4} />
            {/* Cold key so the shell and debris stay grey; the only warm light
                comes from the core itself, which is the point. */}
            <directionalLight position={[-5, 6, 6]} intensity={1.6} color="#ffffff" />
            <pointLight position={[0, 0, 2.4]} intensity={34} distance={12} color="#dc2626" />
            <pointLight position={[5, -3, 3]} intensity={10} distance={20} color="#a1a1aa" />
            <ImpactRig slide={slide} />
        </Canvas>
    );
}

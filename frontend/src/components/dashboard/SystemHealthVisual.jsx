import React, { memo, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Line } from '@react-three/drei';
import * as THREE from 'three';

const NODE_POSITIONS = [
    [-1.45, 0.25, 0.15],
    [-0.75, 0.95, -0.1],
    [0.15, 1.2, 0],
    [1.05, 0.72, 0.12],
    [1.45, -0.2, -0.08],
    [0.7, -0.95, 0.1],
    [-0.25, -1.15, -0.08],
    [-1.15, -0.65, 0.05],
];

const Network = memo(() => {
    const group = useRef(null);
    const center = useMemo(() => new THREE.Vector3(0, 0, 0), []);

    useFrame((state, delta) => {
        if (!group.current) return;
        group.current.rotation.z += delta * 0.045;
        group.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.28) * 0.11;
    });

    return (
        <group ref={group}>
            <Float speed={1.25} rotationIntensity={0.15} floatIntensity={0.22}>
                <mesh>
                    <icosahedronGeometry args={[0.45, 2]} />
                    <meshStandardMaterial color="#18181b" roughness={0.24} metalness={0.32} />
                </mesh>
                <mesh scale={1.22}>
                    <icosahedronGeometry args={[0.45, 1]} />
                    <meshBasicMaterial color="#34d399" transparent opacity={0.16} wireframe />
                </mesh>
            </Float>

            {NODE_POSITIONS.map((position, index) => (
                <group key={index}>
                    <Line
                        points={[center, new THREE.Vector3(...position)]}
                        color="#6ee7b7"
                        transparent
                        opacity={0.34}
                        lineWidth={0.7}
                    />
                    <Float speed={0.9 + index * 0.05} rotationIntensity={0.1} floatIntensity={0.16}>
                        <mesh position={position}>
                            <sphereGeometry args={[index % 3 === 0 ? 0.105 : 0.075, 14, 14]} />
                            <meshStandardMaterial
                                color={index % 3 === 0 ? '#34d399' : '#a1a1aa'}
                                emissive={index % 3 === 0 ? '#047857' : '#3f3f46'}
                                emissiveIntensity={0.24}
                                roughness={0.35}
                            />
                        </mesh>
                    </Float>
                </group>
            ))}

            <mesh rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[1.75, 0.008, 8, 96]} />
                <meshBasicMaterial color="#52525b" transparent opacity={0.5} />
            </mesh>
        </group>
    );
});

Network.displayName = 'Network';

const SystemHealthVisual = () => (
    <div
        className="relative h-full min-h-[210px] overflow-hidden rounded-lg border border-content bg-[radial-gradient(circle_at_50%_40%,rgba(4,120,87,0.22),transparent_58%),linear-gradient(145deg,#18181b,#0a0a0a)]"
        role="img"
        aria-label="Animated network showing healthy connected incident monitoring services"
    >
        <Canvas
            dpr={[1, 1.5]}
            camera={{ position: [0, 0, 4.8], fov: 42 }}
            gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        >
            <ambientLight intensity={1.25} />
            <directionalLight position={[3, 3, 4]} intensity={2.2} color="#ffffff" />
            <pointLight position={[-3, -2, 2]} intensity={6} distance={8} color="#047857" />
            <Network />
        </Canvas>
        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-between rounded-lg border border-white/10 bg-white/10 px-3 py-2 text-white backdrop-blur-md">
            <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/60">Network health</p>
                <p className="mt-0.5 text-xs font-semibold text-white">All response nodes connected</p>
            </div>
            <span className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,.8)]" />
                Live
            </span>
        </div>
    </div>
);

export default memo(SystemHealthVisual);

import React, { useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Sparkles, Icosahedron, MeshDistortMaterial } from '@react-three/drei';

const NODE_COLORS = ['#0f766e', '#6b7f78', '#18433d', '#398477', '#8ca69f', '#0f766e'];

/** Central glowing "security core". */
function SecurityCore() {
    return (
        <Float speed={1.3} rotationIntensity={0.5} floatIntensity={0.9}>
            <Icosahedron args={[1.25, 1]}>
                <MeshDistortMaterial
                    color="#18433d"
                    emissive="#1e3a8a"
                    emissiveIntensity={0.65}
                    distort={0.28}
                    speed={1.4}
                    roughness={0.15}
                    metalness={0.6}
                />
            </Icosahedron>
        </Float>
    );
}

/** Faint slowly-rotating wireframe shell around the core. */
function WireShell() {
    const ref = useRef();
    useFrame((_, delta) => {
        if (ref.current) ref.current.rotation.y += delta * 0.05;
    });
    return (
        <mesh ref={ref}>
            <icosahedronGeometry args={[2.25, 1]} />
            <meshBasicMaterial wireframe color="#1e3a8a" transparent opacity={0.25} />
        </mesh>
    );
}

/** Emissive "API nodes" orbiting on a ring. */
function Nodes() {
    const group = useRef();
    const nodes = useMemo(() => {
        const count = 6;
        return Array.from({ length: count }, (_, i) => {
            const a = (i / count) * Math.PI * 2;
            const r = 2.45;
            return {
                position: [Math.cos(a) * r, Math.sin(a) * 0.55, Math.sin(a) * r],
                color: NODE_COLORS[i % NODE_COLORS.length],
            };
        });
    }, []);

    useFrame((_, delta) => {
        if (group.current) group.current.rotation.y += delta * 0.15;
    });

    return (
        <group ref={group}>
            {nodes.map((n, i) => (
                <Float key={i} speed={2} rotationIntensity={0.4} floatIntensity={0.8}>
                    <mesh position={n.position}>
                        <sphereGeometry args={[0.16, 24, 24]} />
                        <meshStandardMaterial
                            color={n.color}
                            emissive={n.color}
                            emissiveIntensity={1.5}
                            roughness={0.2}
                            metalness={0.3}
                        />
                    </mesh>
                </Float>
            ))}
        </group>
    );
}

/** Gently steers the whole scene toward the pointer for a parallax feel. */
function Rig() {
    const group = useRef();
    useFrame((state) => {
        if (!group.current) return;
        const targetY = state.pointer.x * 0.35;
        const targetX = -state.pointer.y * 0.22;
        group.current.rotation.y += (targetY - group.current.rotation.y) * 0.04;
        group.current.rotation.x += (targetX - group.current.rotation.x) * 0.04;
    });
    return (
        <group ref={group}>
            <SecurityCore />
            <WireShell />
            <Nodes />
        </group>
    );
}

export default function HeroScene() {
    return (
        <Canvas
            dpr={[1, 2]}
            camera={{ position: [0, 0, 6], fov: 45 }}
            gl={{ antialias: true, alpha: true }}
            style={{ background: 'transparent' }}
            aria-hidden="true"
        >
            <ambientLight intensity={0.55} />
            <directionalLight position={[4, 5, 3]} intensity={1.5} />
            <pointLight position={[-4, -2, 2]} intensity={30} distance={14} color="#0f766e" />
            <pointLight position={[4, 2, -2]} intensity={30} distance={14} color="#6b7f78" />
            <Rig />
            <Sparkles count={70} scale={7} size={2} speed={0.3} color="#7cc7ff" />
        </Canvas>
    );
}

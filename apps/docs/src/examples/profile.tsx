"use client";

import { Scene, Image, Morph, Group, Text } from "@nmmty/adapter-react";
import { acrylic } from "@nmmty/lazycanvas/effects";

export default function Profile() {

    const userinfo = {
        username: "HitomiHiumi",
        description: "No description available",
        avatar: "/example/d34d1bbed57321667bdcdffe3044c33f.jpg",
        banner: "/example/default_banner.jpg",
        level: 6,
        xp: 234,
        msg: 64,
        voice: 67,
        cash: 7562,
        stars: 8,
    }

    return (
        <Scene width={900} height={350}>
            <Group layout={{ width: 900, height: 350, justifyContent: "center", alignItems: "center" }}>
                <Image
                    src={userinfo.banner}
                    size={{ width: 900, height: 350, radius: { all: 50 } }}
                    layout={{ position: "absolute" }}
                />
                <Morph
                    layout={{ width: 840, height: 225, justifyContent: "center", alignItems: "center", flexDirection: "row", gap: 15 }}
                    size={{ width: 840, height: 225, radius: { all: 50 } }}
                    effects={acrylic({ color: "rgba(0, 0, 0, 0.25)", blur: 20 })}
                    stroke={{ width: 2, color: "rgba(255, 255, 255, 1)" }}
                >
                    <Group layout={{ width: 176, height: 176, justifyContent: "center", alignItems: "center" }}>
                        <Image
                            src={userinfo.avatar}
                            size={{ width: 166, height: 166, radius: { all: 83 } }}
                            stroke={{ width: 3, color: "rgba(255, 255, 255, 1)", align: "outside", gap: 3 }}
                        />
                        <Group layout={{ width: 38, height: 38, justifyContent: "center", alignItems: "center", position: "absolute", bottom: 5, left: 12 }}>
                            <Morph
                                size={{ width: 36, height: 36, radius: { all: 19 } }}
                                color="#1a1a1a"
                                stroke={{ width: 2, color: "rgba(255, 255, 255, 1)", align: "outside" }}
                                layout={{ position: "absolute", top: 0, left: 0 }}
                            />
                            <Text
                                text={userinfo.level.toString()}
                                color="#ffffff"
                                font={{ family: "Pangolin", size: 20, weight: 400 }}
                                align={"center"}
                                baseline={"middle"}
                                // Pangolin digits sit above the middle of their line box.
                                transform={{ translate: { x: -1, y: 1 } }}
                                />
                        </Group>
                    </Group>
                    <Group
                        layout={{ width: 580, height: 150, justifyContent: "center", alignItems: "flex-start", gap: 10 }}>
                        <Group
                            layout={{ width: 580, height: 58, justifyContent: "flex-start", alignItems: "flex-start", flexDirection: "column" }}>
                            <Text
                                text={userinfo.username}
                                color="#ffffff"
                                font={{ family: "Pangolin", size: 40, weight: 400 }}
                                align={"left"}
                            />
                            <Text
                                text={userinfo.description}
                                color="#ffffff"
                                font={{ family: "Pangolin", size: 18, weight: 400 }}
                                align={"left"}
                                opacity={0.4}
                            />
                        </Group>
                        <Group
                            layout={{ width: 580, height: 30, justifyContent: "flex-start", alignItems: "flex-start", flexDirection: "column" }}>
                            <Group layout={{ width: 580, height: 30, justifyContent: "space-between", flexDirection: "row", gap: 10 }}>
                                <Text
                                    text="XP"
                                    color="#ffffff"
                                    font={{ family: "Pangolin", size: 22, weight: 400 }}
                                    align={"left"}
                                />
                                <Text
                                    text={userinfo.xp + " / " + userinfo.level * 155}
                                    color="#ffffff"
                                    font={{ family: "Pangolin", size: 22, weight: 400 }}
                                    align={"right"}
                                />
                            </Group>
                            <Morph
                                size={{ width: 580, height: 7, radius: { all: 4 } }}
                                color="#696969"
                                layout={{ position: "absolute", top: 23, left: 0 }}
                            />
                            <Morph
                                size={{ width: (userinfo.xp / (userinfo.level * 155)) * 580, height: 7, radius: { all: 4 } }}
                                color="#ffffff"
                                layout={{ position: "absolute", top: 23, left: 0 }}
                            />
                        </Group>
                        <Group layout={{ width: 580, height: 45, justifyContent: "space-between", flexDirection: "row", gap: 7 }}>
                            {["msg", "voice", "cash", "stars"].map((item) => (
                                <Morph
                                    key={item}
                                    size={{ width: 140, height: 45, radius: { all: 10 } }}
                                    stroke={{ width: 2, color: "rgba(255, 255, 255, 1)", align: "center" }}
                                    layout={{ justifyContent: "space-between", alignItems: "center", flexDirection: "row", padding: 10 }}
                                >
                                    <Image
                                        src={'/example/' + item + '.png'}
                                        size={{ width: 30, height: 30 }}
                                    />
                                    <Group layout={{ width: 90, height: 45, justifyContent: "center", alignItems: "center" }}>
                                        <Text
                                            text={userinfo[item as keyof typeof userinfo].toString()}
                                            color="#ffffff"
                                            font={{ family: "Pangolin", size: 23, weight: 400 }}
                                            align={"center"}
                                            baseline={"middle"}
                                            // Pangolin digits sit above the middle of their line box.
                                            transform={{ translate: { x: 0, y: 3 } }}
                                        />
                                    </Group>
                                </Morph>
                            ))}
                        </Group>
                    </Group>
                </Morph>
            </Group>
        </Scene>
    )
}
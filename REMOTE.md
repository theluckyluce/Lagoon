# Lagoon · Optional remote access

The supported setup here is [home play](M5.md) on trusted Wi-Fi. The Windows home launcher binds a single private IPv4 address and serves HTTP. The local launcher is restricted to this PC. Neither configures router forwarding, firewall exceptions, public DNS or a tunnel.

Leave remote play disabled. Do not forward the game port to the internet or share the host passcode, original data folder, backup or TV link publicly. Remote hosting requires a separate deployment with encrypted transport, host authentication, an origin and proxy configuration compatible with Socket.IO and tests for room, media and owner isolation. The repository’s inherited hosting examples have not been validated for public Lagoon play.

The Docker check is isolated on loopback. A production deployment is outside this milestone.

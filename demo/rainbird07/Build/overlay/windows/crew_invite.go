package main

import (
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"encoding/base64"
	"encoding/binary"
	"errors"
	"math/big"
	"net"
	"net/netip"
	"sort"
	"strings"
	"time"
)

type crewAddress struct {
	IP   string `json:"ip"`
	Name string `json:"name"`
}

var crewShared = netip.MustParsePrefix("100.64.0.0/10")

func crewIP(ip string) bool {
	a, err := netip.ParseAddr(ip)
	return err == nil && a.Is4() && (a.IsPrivate() || a.IsLoopback() || crewShared.Contains(a))
}

func crewAdapters() []crewAddress {
	var out []crewAddress
	hasLocal := false
	ifaces, _ := net.Interfaces()
	for _, iface := range ifaces {
		if iface.Flags&net.FlagUp == 0 {
			continue
		}
		addrs, _ := iface.Addrs()
		for _, addr := range addrs {
			ip, _, err := net.ParseCIDR(addr.String())
			if err == nil && crewIP(ip.String()) {
				out = append(out, crewAddress{ip.String(), iface.Name})
				hasLocal = hasLocal || ip.String() == "127.0.0.1"
			}
		}
	}
	// Some sandboxes cannot enumerate interfaces. The loopback address
	// remains valid for private local sessions in that case.
	if !hasLocal {
		out = append(out, crewAddress{"127.0.0.1", "本机回环"})
	}
	// Show adapters suitable for other machines before the local-only address.
	sort.SliceStable(out, func(i, j int) bool {
		return !net.ParseIP(out[i].IP).IsLoopback() && net.ParseIP(out[j].IP).IsLoopback()
	})
	return out
}

const (
	invitePrefix = "LT5-"
	secretSize   = 24
	inviteSize   = 4 + 2 + sha256.Size + secretSize
)

// The invitation is the trust bootstrap. No server list, DNS, CA or stored
// identity. Every new lobby gets an independent key and admission secret.
func newInvite(addr *net.TCPAddr) (string, *tls.Config, [secretSize]byte, error) {
	var secret [secretSize]byte
	if _, err := rand.Read(secret[:]); err != nil {
		return "", nil, secret, err
	}
	pub, key, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		return "", nil, secret, err
	}
	now := time.Now()
	cert := &x509.Certificate{SerialNumber: big.NewInt(1), NotBefore: now.Add(-time.Hour), NotAfter: now.Add(24 * time.Hour),
		KeyUsage: x509.KeyUsageDigitalSignature, ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}, IPAddresses: []net.IP{addr.IP}}
	der, err := x509.CreateCertificate(rand.Reader, cert, cert, pub, key)
	if err != nil {
		return "", nil, secret, err
	}
	cfg := &tls.Config{
		MinVersion:             tls.VersionTLS13,
		Certificates:           []tls.Certificate{{Certificate: [][]byte{der}, PrivateKey: key}},
		SessionTicketsDisabled: true,
	}
	pin := sha256.Sum256(der)
	var data [inviteSize]byte
	copy(data[:4], addr.IP.To4())
	binary.BigEndian.PutUint16(data[4:6], uint16(addr.Port))
	copy(data[6:], pin[:])
	copy(data[6+sha256.Size:], secret[:])
	return invitePrefix + base64.RawURLEncoding.EncodeToString(data[:]), cfg, secret, nil
}

func readInvite(code string) (string, *tls.Config, [secretSize]byte, bool) {
	var secret [secretSize]byte
	text, ok := strings.CutPrefix(strings.TrimSpace(code), invitePrefix)
	if !ok || len(text) != base64.RawURLEncoding.EncodedLen(inviteSize) {
		return "", nil, secret, false
	}
	data, err := base64.RawURLEncoding.Strict().DecodeString(text)
	if err != nil || len(data) != inviteSize {
		return "", nil, secret, false
	}
	ip := netip.AddrFrom4([4]byte(data[:4]))
	port := binary.BigEndian.Uint16(data[4:6])
	if port == 0 || !crewIP(ip.String()) {
		return "", nil, secret, false
	}
	pin := [sha256.Size]byte(data[6 : 6+sha256.Size])
	copy(secret[:], data[6+sha256.Size:])
	cfg := &tls.Config{
		MinVersion: tls.VersionTLS13,
		// The host is self-signed. Require the exact invited certificate during
		// the TLS handshake, before the client transmits any secret or game data.
		InsecureSkipVerify: true,
		VerifyConnection: func(cs tls.ConnectionState) error {
			if len(cs.PeerCertificates) != 1 || sha256.Sum256(cs.PeerCertificates[0].Raw) != pin {
				return errors.New("房间证书与邀请码不一致")
			}
			return nil
		},
	}
	return netip.AddrPortFrom(ip, port).String(), cfg, secret, true
}

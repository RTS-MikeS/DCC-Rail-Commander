#!/bin/bash

if type update-alternatives >/dev/null 2>&1; then
    # Remove previous link if it doesn't use update-alternatives
    if [ -L '/usr/bin/dcc-rail-commander' -a -e '/usr/bin/dcc-rail-commander' -a "`readlink '/usr/bin/dcc-rail-commander'`" != '/etc/alternatives/dcc-rail-commander' ]; then
        rm -f '/usr/bin/dcc-rail-commander'
    fi
    update-alternatives --install '/usr/bin/dcc-rail-commander' 'dcc-rail-commander' '/opt/DCC Rail Commander/dcc-rail-commander' 100 || ln -sf '/opt/DCC Rail Commander/dcc-rail-commander' '/usr/bin/dcc-rail-commander'
else
    ln -sf '/opt/DCC Rail Commander/dcc-rail-commander' '/usr/bin/dcc-rail-commander'
fi

# Check if user namespaces are supported by the kernel and working with a quick test:
if ! { [[ -L /proc/self/ns/user ]] && unshare --user true; }; then
    # Use SUID chrome-sandbox only on systems without user namespaces:
    chmod 4755 '/opt/DCC Rail Commander/chrome-sandbox' || true
else
    chmod 0755 '/opt/DCC Rail Commander/chrome-sandbox' || true
fi

if hash update-mime-database 2>/dev/null; then
    update-mime-database /usr/share/mime || true
fi

if hash update-desktop-database 2>/dev/null; then
    update-desktop-database /usr/share/applications || true
fi

# Install apparmor profile. (Ubuntu 24+)
# First check if the version of AppArmor running on the device supports our profile.
# This is in order to keep backwards compatibility with Ubuntu 22.04 which does not support abi/4.0.
# In that case, we just skip installing the profile since the app runs fine without it on 22.04.
#
# Those apparmor_parser flags are akin to performing a dry run of loading a profile.
# https://wiki.debian.org/AppArmor/HowToUse#Dumping_profiles
#
# Unfortunately, at the moment AppArmor doesn't have a good story for backwards compatibility.
# https://askubuntu.com/questions/1517272/writing-a-backwards-compatible-apparmor-profile
if apparmor_status --enabled > /dev/null 2>&1; then
  APPARMOR_PROFILE_SOURCE='/opt/DCC Rail Commander/resources/apparmor-profile'
  APPARMOR_PROFILE_TARGET='/etc/apparmor.d/dcc-rail-commander'
  if apparmor_parser --skip-kernel-load --debug "$APPARMOR_PROFILE_SOURCE" > /dev/null 2>&1; then
    cp -f "$APPARMOR_PROFILE_SOURCE" "$APPARMOR_PROFILE_TARGET"

    # Updating the current AppArmor profile is not possible and probably not meaningful in a chroot'ed environment.
    # Use cases are for example environments where images for clients are maintained.
    # There, AppArmor might correctly be installed, but live updating makes no sense.
    if ! { [ -x '/usr/bin/ischroot' ] && /usr/bin/ischroot; } && hash apparmor_parser 2>/dev/null; then
      # Extra flags taken from dh_apparmor:
      # > By using '-W -T' we ensure that any abstraction updates are also pulled in.
      # https://wiki.debian.org/AppArmor/Contribute/FirstTimeProfileImport
      apparmor_parser --replace --write-cache --skip-read-cache "$APPARMOR_PROFILE_TARGET"
    fi
  else
    echo "Skipping the installation of the AppArmor profile as this version of AppArmor does not seem to support the bundled profile"
  fi
fi

# Serial/USB access for DCC-EX boards (Arduino, CH340, CP210x, FTDI, Espressif).
# uaccess grants the logged-in desktop user access; dialout covers headless/SSH use.
cat > /etc/udev/rules.d/99-dcc-rail-commander.rules <<'RULES'
# Installed by dcc-rail-commander
SUBSYSTEM=="tty", ATTRS{idVendor}=="2341|0403|10c4|1a86|303a|0483", MODE="0660", GROUP="dialout", TAG+="uaccess"
SUBSYSTEM=="usb", ATTRS{idVendor}=="2341|0403|10c4|1a86|303a|0483", MODE="0660", GROUP="dialout", TAG+="uaccess"
RULES
if hash udevadm 2>/dev/null && ! { [ -x '/usr/bin/ischroot' ] && /usr/bin/ischroot; }; then
    udevadm control --reload-rules 2>/dev/null || true
    udevadm trigger --subsystem-match=tty --subsystem-match=usb 2>/dev/null || true
fi

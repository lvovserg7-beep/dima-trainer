// Blocks the keyboard while a mission is on screen (Ctrl+Alt+Del cannot be blocked).
// Usage: keyblocker.exe <parentPid> [maxSeconds]
// Exits (and releases the keyboard) when stdin closes, the parent dies or time runs out.
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

static class KeyBlocker
{
    private delegate IntPtr HookProc(int nCode, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr SetWindowsHookEx(int idHook, HookProc fn, IntPtr hMod, uint threadId);
    [DllImport("user32.dll")]
    private static extern bool UnhookWindowsHookEx(IntPtr hook);
    [DllImport("user32.dll")]
    private static extern IntPtr CallNextHookEx(IntPtr hook, int nCode, IntPtr wParam, IntPtr lParam);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr GetModuleHandle(string name);

    private static HookProc proc = Callback;
    private static IntPtr hook;

    // The mission is mouse only, so every key press is swallowed: Win, Alt+Tab, Alt+F4,
    // media keys, and a space that could otherwise restart the video behind the window.
    // Key releases pass through, so that no modifier stays "stuck" afterwards.
    private static IntPtr Callback(int nCode, IntPtr wParam, IntPtr lParam)
    {
        if (nCode >= 0 && (Marshal.ReadInt32(lParam, 8) & 0x80) == 0) return (IntPtr)1;
        return CallNextHookEx(hook, nCode, wParam, lParam);
    }

    [STAThread]
    static int Main(string[] args)
    {
        int parentPid = 0;
        int maxSeconds = 0;
        if (args.Length > 0) int.TryParse(args[0], out parentPid);
        if (args.Length > 1) int.TryParse(args[1], out maxSeconds);

        hook = SetWindowsHookEx(13, proc, GetModuleHandle(null), 0);
        if (hook == IntPtr.Zero) return 1;

        Thread stdin = new Thread(delegate()
        {
            try { while (Console.ReadLine() != null) { } } catch { }
            Environment.Exit(0);
        });
        stdin.IsBackground = true;
        stdin.Start();

        if (parentPid > 0)
        {
            Thread watch = new Thread(delegate()
            {
                try { Process.GetProcessById(parentPid).WaitForExit(); } catch { }
                Environment.Exit(0);
            });
            watch.IsBackground = true;
            watch.Start();
        }

        System.Threading.Timer limit = null;
        if (maxSeconds > 0)
            limit = new System.Threading.Timer(delegate { Environment.Exit(0); }, null, maxSeconds * 1000, Timeout.Infinite);

        Console.WriteLine("ready");
        Application.Run();
        GC.KeepAlive(limit);
        UnhookWindowsHookEx(hook);
        return 0;
    }
}

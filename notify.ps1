# 桌面通知小窗：顶置在右下角，右上角有 × 可关闭，9 秒后也会自己关掉。
# 数据从环境变量 PP_NOTIFY 进来（UTF-8 的 base64 JSON）：{ t: title, b: body, s?: seconds }
$ErrorActionPreference = 'Stop'
try {
  Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase
  $j = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($env:PP_NOTIFY)) | ConvertFrom-Json
  $secs = 9
  if ($j.s) { $secs = [double]$j.s }
  $w = New-Object System.Windows.Window
  $w.WindowStyle = [System.Windows.WindowStyle]::None
  $w.AllowsTransparency = $true
  $w.Background = [System.Windows.Media.Brushes]::Transparent
  $w.Topmost = $true
  $w.ShowInTaskbar = $false
  $w.ShowActivated = $false
  $w.ResizeMode = [System.Windows.ResizeMode]::NoResize
  $w.Width = 380
  $w.SizeToContent = [System.Windows.SizeToContent]::Height
  $w.WindowStartupLocation = [System.Windows.WindowStartupLocation]::Manual
  $area = [System.Windows.SystemParameters]::WorkArea
  $w.Left = $area.Right - 396
  $w.Top = $area.Bottom - 170
  $b = New-Object System.Windows.Controls.Border
  $b.CornerRadius = New-Object System.Windows.CornerRadius 10
  $b.Padding = New-Object System.Windows.Thickness 16, 10, 10, 12
  $b.Background = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.Color]::FromArgb(242, 20, 28, 44))
  $b.BorderBrush = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.Color]::FromArgb(255, 251, 191, 36))
  $b.BorderThickness = New-Object System.Windows.Thickness 1
  $sp = New-Object System.Windows.Controls.StackPanel
  $dp = New-Object System.Windows.Controls.DockPanel
  $btn = New-Object System.Windows.Controls.Button
  $btn.Content = '×'
  $btn.Width = 22
  $btn.Height = 22
  $btn.FontSize = 16
  $btn.Padding = New-Object System.Windows.Thickness 0, 0, 0, 2
  $btn.Cursor = [System.Windows.Input.Cursors]::Hand
  $btn.Focusable = $false
  $btn.Foreground = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.Color]::FromArgb(170, 255, 255, 255))
  $btn.Background = [System.Windows.Media.Brushes]::Transparent
  $btn.BorderThickness = New-Object System.Windows.Thickness 0
  $btn.Add_Click({ try { $w.Close() } catch {} })
  [System.Windows.Controls.DockPanel]::SetDock($btn, [System.Windows.Controls.Dock]::Right)
  $t1 = New-Object System.Windows.Controls.TextBlock
  $t1.Text = [string]$j.t
  $t1.Foreground = [System.Windows.Media.Brushes]::White
  $t1.FontSize = 14
  $t1.FontWeight = [System.Windows.FontWeights]::SemiBold
  $t1.VerticalAlignment = [System.Windows.VerticalAlignment]::Center
  [void]$dp.Children.Add($btn)
  [void]$dp.Children.Add($t1)
  $t2 = New-Object System.Windows.Controls.TextBlock
  $t2.Text = [string]$j.b
  $t2.Foreground = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.Color]::FromArgb(255, 226, 232, 240))
  $t2.FontSize = 12.5
  $t2.TextWrapping = [System.Windows.TextWrapping]::Wrap
  $t2.Margin = New-Object System.Windows.Thickness 0, 6, 6, 0
  [void]$sp.Children.Add($dp)
  [void]$sp.Children.Add($t2)
  $b.Child = $sp
  $w.Content = $b
  $w.Add_MouseLeftButtonUp({ try { $w.Close() } catch {} })
  $w.Add_Loaded({
    try {
      $w.Left = $area.Right - $w.ActualWidth - 16
      $w.Top = $area.Bottom - $w.ActualHeight - 20
    } catch {}
  })
  $timer = New-Object System.Windows.Threading.DispatcherTimer
  $timer.Interval = [TimeSpan]::FromSeconds($secs)
  $timer.Add_Tick({ try { $timer.Stop(); $w.Close() } catch {} })
  $timer.Start()
  [void]$w.ShowDialog()
} catch {}
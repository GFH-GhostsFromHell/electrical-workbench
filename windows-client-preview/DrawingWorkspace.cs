using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Shapes;
using System.Windows.Automation;

namespace Workbench.WindowsPreview;
public sealed class DrawingWorkspace : Grid
{
    private readonly Canvas _plan=new(){Width=740,Height=450,Background=Brushes.White,ClipToBounds=true};
    private readonly Canvas _markup=new(){Width=740,Height=450,Background=Brushes.Transparent,ClipToBounds=true};
    private readonly TextBlock _status=new(){Text="Choose Start, End or Obstruction and tap the plan.",TextWrapping=TextWrapping.Wrap,FontSize=14};
    private readonly List<(Point p,string kind)> _marks=new();
    private string _kind="Start";
    public DrawingWorkspace(){
        RowDefinitions.Add(new RowDefinition{Height=GridLength.Auto});RowDefinitions.Add(new RowDefinition());RowDefinitions.Add(new RowDefinition{Height=GridLength.Auto});
        var head=new StackPanel();head.Children.Add(new TextBlock{Text="Drawing walk-down",FontSize=25,FontWeight=FontWeights.SemiBold});head.Children.Add(new TextBlock{Text="Fictional condo corridor · not to scale · local interaction prototype",Margin=new Thickness(0,4,0,8)});
        var actions=new WrapPanel();foreach(var kind in new[]{"Start","End","Obstruction"}){var k=kind;var b=new Button{Content=k};b.Click+=(_,_)=>{_kind=k;_status.Text="Tap the drawing to place "+k.ToLowerInvariant()+".";};actions.Children.Add(b);}var undo=new Button{Content="Undo"};undo.Click+=(_,_)=>{if(_marks.Count>0){_marks.RemoveAt(_marks.Count-1);Render();}};var clear=new Button{Content="Reset"};clear.Click+=(_,_)=>{_marks.Clear();Render();};actions.Children.Add(undo);actions.Children.Add(clear);head.Children.Add(actions);Children.Add(head);
        var grid=new Grid{Width=740,Height=450};grid.Children.Add(_plan);grid.Children.Add(_markup);BuildPlan();
        var view=new Viewbox{Stretch=Stretch.Uniform,Child=grid,Margin=new Thickness(0,8,0,8)};SetRow(view,1);Children.Add(view);SetRow(_status,2);Children.Add(_status);
        _markup.Focusable=true;AutomationProperties.SetName(_markup,"Fictional drawing marker canvas");_markup.MouseLeftButtonDown+=(_,e)=>{Place(e.GetPosition(_markup));e.Handled=true;};
        // Keyboard fallback: arrows move a cursor in drawing units, Enter places a marker.
        var cursor=new Point(370,225);_markup.KeyDown+=(_,e)=>{switch(e.Key){case Key.Left:cursor.X=Math.Max(20,cursor.X-10);break;case Key.Right:cursor.X=Math.Min(720,cursor.X+10);break;case Key.Up:cursor.Y=Math.Max(20,cursor.Y-10);break;case Key.Down:cursor.Y=Math.Min(430,cursor.Y+10);break;case Key.Enter:Place(cursor);e.Handled=true;return;default:return;}_status.Text=$"Keyboard cursor {cursor.X:0}, {cursor.Y:0}; Enter to place {_kind.ToLowerInvariant()}.";e.Handled=true;};
    }
    private void Place(Point p){if(p.X<0||p.Y<0||p.X>740||p.Y>450||_marks.Count>=50)return;_marks.Add((p,_kind));Render();}
    private void BuildPlan(){
        Rect(32,30,676,386,Brushes.White,Brushes.SlateGray,4);Rect(40,178,660,90,new SolidColorBrush(Color.FromRgb(226,238,243)),Brushes.SlateGray,2);
        for(int i=0;i<3;i++){Rect(40+i*220,40,220,138,Brushes.WhiteSmoke,Brushes.SlateGray,2);Rect(40+i*220,268,220,138,Brushes.WhiteSmoke,Brushes.SlateGray,2);Text(65+i*220,75,"SUITE "+(101+i),18);Text(65+i*220,310,"SUITE "+(104+i),18);}
        Rect(55,195,54,52,Brushes.LightSteelBlue,Brushes.SlateGray,2);Text(60,210,"ELEC",12);Text(290,210,"CORRIDOR",19);Text(47,9,"FICTIONAL PLAN A-01 · NOT TO SCALE",13);Text(44,423,"Markers are location notes only. No route, clearance or electrical approval.",13);
    }
    private void Rect(double x,double y,double w,double h,Brush fill,Brush stroke,double line){var q=new Rectangle{Width=w,Height=h,Fill=fill,Stroke=stroke,StrokeThickness=line};Canvas.SetLeft(q,x);Canvas.SetTop(q,y);_plan.Children.Add(q);}
    private void Text(double x,double y,string text,double size){var q=new TextBlock{Text=text,FontSize=size,Foreground=Brushes.DarkSlateGray,FontWeight=FontWeights.SemiBold};Canvas.SetLeft(q,x);Canvas.SetTop(q,y);_plan.Children.Add(q);}
    private void Render(){_markup.Children.Clear();foreach(var m in _marks){var colour=m.kind=="Start"?Brushes.SeaGreen:m.kind=="End"?Brushes.RoyalBlue:Brushes.DarkOrange;var ellipse=new Ellipse{Width=28,Height=28,Fill=colour,Stroke=Brushes.White,StrokeThickness=2,IsHitTestVisible=false};Canvas.SetLeft(ellipse,m.p.X-14);Canvas.SetTop(ellipse,m.p.Y-14);_markup.Children.Add(ellipse);var label=new TextBlock{Text=m.kind,Foreground=Brushes.Black,Background=Brushes.White,FontWeight=FontWeights.Bold,FontSize=14,IsHitTestVisible=false};Canvas.SetLeft(label,Math.Min(m.p.X+16,650));Canvas.SetTop(label,Math.Min(m.p.Y,430));_markup.Children.Add(label);} _status.Text=$"{_marks.Count} markers · {_kind} selected · no measured dimensions or routing";}
}
